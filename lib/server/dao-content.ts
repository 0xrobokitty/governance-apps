import { cancelBody } from "@/lib/feed-transport";
import type { Hex } from "viem";
import { isProductionMode } from "@/lib/runtime/runtime-mode";
import { readDaoBoundedBytes, validateDaoPublicationBytes } from "@/lib/clients/dao/publication";
import { validateDaoForumTopic } from "@/lib/clients/dao/forum";
import { DAO_PUBLICATION_DEFAULT_LIMITS, DaoPublicationPolicyError, daoPublicationLimits, requireDaoPublicationEnabled } from "./dao-publication-policy";
import { DaoPublicationStore, daoPublicationDatabase } from "./dao-publication-store";

const WHITESPACE_PATTERN = /\s/;

const PINATA_UPLOAD = "https://api.pinata.cloud/pinning/pinFileToIPFS";
export function daoPublicationServiceConfiguration() {
  try {
    const local = process.env.DAO_PUBLICATION_TEST_ORIGIN;
    if (local) {
      const url = new URL(local);
      if (isProductionMode() || url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
          url.origin !== local) throw new Error("Invalid local seam");
      return { upload: local + "/pinning/pinFileToIPFS", gateway: local + "/ipfs/", authorization: undefined };
    }
    const gateway = new URL(process.env.DAO_IPFS_GATEWAY_URL ?? "");
    const key = process.env.DAO_PINATA_JWT;
    if (!key || WHITESPACE_PATTERN.test(key) || gateway.protocol !== "https:" || gateway.username || gateway.password ||
        gateway.search || gateway.hash || !gateway.pathname.endsWith("/ipfs/") ||
        ["localhost", "127.0.0.1", "[::1]"].includes(gateway.hostname)) throw new Error("Invalid configuration");
    return { upload: PINATA_UPLOAD, gateway: gateway.href, authorization: "Bearer " + key };
  } catch { throw new DaoPublicationPolicyError("unavailable", 503); }
}
type Service = ReturnType<typeof daoPublicationServiceConfiguration>;

export async function uploadDaoPinataFile(bytes: Uint8Array, service: Service) {
  return uploadVerifiedBytes(bytes, service, validateDaoPublicationBytes(bytes).cid);
}

async function uploadVerifiedBytes(bytes: Uint8Array, service: Service, cid: string) {
  const body = new FormData();
  body.append("file", new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" }), cid + ".json");
  body.append("pinataOptions", JSON.stringify({ cidVersion: 1, wrapWithDirectory: false }));
  const response = await fetch(service.upload, {
    // Do not follow redirects or forward upload credentials to another URL.
    method: "POST", body, cache: "no-store", redirect: "manual", credentials: "omit",
    headers: service.authorization ? { Authorization: service.authorization } : {},
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) { cancelBody(response.body); throw new DaoPublicationPolicyError("verification_pending", 503); }
  const result: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await readDaoBoundedBytes(response, 4096)));
  if (!result || typeof result !== "object" || !("IpfsHash" in result) || result.IpfsHash !== cid ||
      !("PinSize" in result) || result.PinSize !== bytes.length) throw new DaoPublicationPolicyError("verification_pending", 503);
}

export async function retrieveDaoPinataFile(bytes: Uint8Array, service: Service) {
  return retrieveVerifiedBytes(bytes, service, validateDaoPublicationBytes(bytes).cid);
}

async function retrieveVerifiedBytes(bytes: Uint8Array, service: Service, cid: string) {
  // Gateway requests never receive upload authorization, including redirects.
  const response = await fetch(service.gateway + cid, {
    cache: "no-store", redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) { cancelBody(response.body); throw new DaoPublicationPolicyError("verification_pending", 503); }
  const retained = await readDaoBoundedBytes(response);
  if (retained.length !== bytes.length || retained.some((byte, i) => byte !== bytes[i])) {
    throw new DaoPublicationPolicyError("verification_pending", 503);
  }
}

export async function publishDaoContent(bytes: Uint8Array) {
  requireDaoPublicationEnabled();
  const { content, digest, cid } = validateDaoPublicationBytes(bytes);
  const service = daoPublicationServiceConfiguration();
  const store = new DaoPublicationStore(await daoPublicationDatabase(), daoPublicationLimits());
  const reservation = await store.reserve(digest, cid, bytes);
  const { token } = reservation;
  if (token === null) return { digest, cid, publishedAt: reservation.publishedAt, state: "already_published" };
  try {
    const topic = await validateDaoForumTopic(content.discussionUrl);
    if (topic.state !== "valid" || topic.topic.normalizedUrl !== content.discussionUrl) {
      throw new DaoPublicationPolicyError("invalid_forum", 422);
    }
    let verified = false;
    let retrievals = 0;
    const verify = async () => {
      await store.spend(digest, token, "retrieval");
      retrievals++;
      try { await retrieveVerifiedBytes(bytes, service, cid); return true; }
      catch { return false; }
    };
    // Gateway availability cannot prove this account accepted an upload.
    // Unacknowledged attempts must upload the same bytes again within the existing budget.
    if (!reservation.uploadAccepted) {
      await store.spend(digest, token, "upload");
      await uploadVerifiedBytes(bytes, service, cid);
      await store.accepted(digest, token);
    }
    // A valid provider acknowledgement never causes an automatic reupload.
    while (!verified && retrievals < 3) {
      if (retrievals > 0) await new Promise(resolve => setTimeout(resolve, 250));
      verified = await verify();
    }
    if (!verified) throw new DaoPublicationPolicyError("verification_pending", 503);
    const publishedAt = await store.verified(digest, token);
    return { digest, cid, publishedAt, state: "published" };
  } catch (error) {
    // Successful verification already cleared the lease. Expiry covers a failed release.
    await store.release(digest, token).catch(() => undefined);
    if (error instanceof DaoPublicationPolicyError) throw error;
    throw new DaoPublicationPolicyError("verification_pending", 503);
  }
}
export async function readStoredDaoContent(digest: Hex) {
  // Recovery is independent of upload configuration, credentials, and the publication switch.
  const store = new DaoPublicationStore(await daoPublicationDatabase(), DAO_PUBLICATION_DEFAULT_LIMITS);
  const row = await store.read(digest);
  if (!row) throw new DaoPublicationPolicyError("unavailable", 503);
  const bytes = new Uint8Array(row.content);
  const identity = validateDaoPublicationBytes(bytes);
  if (identity.digest !== digest || identity.cid !== row.cid) throw new DaoPublicationPolicyError("unavailable", 503);
  return bytes;
}
