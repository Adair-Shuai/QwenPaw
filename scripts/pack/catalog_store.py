"""Access public marketplace metadata in the configured OSS bucket."""

import os


class CatalogStore:
    """Read and update catalog objects without bucket-administration access."""

    def __init__(self, bucket_name):
        import oss2

        self.oss = oss2
        endpoint = os.environ["OSS_ENDPOINT"]
        if not endpoint.startswith(("https://", "http://")):
            endpoint = "https://" + endpoint
        self.bucket = oss2.Bucket(
            oss2.Auth(
                os.environ["OSS_ACCESS_KEY_ID"],
                os.environ["OSS_ACCESS_KEY_SECRET"],
            ),
            endpoint,
            bucket_name,
        )

    def read(self, key):
        try:
            return self.bucket.get_object(key).read()
        except self.oss.exceptions.NoSuchKey:
            return None


def promote_app_catalog(bucket, key, previous, candidate):
    """Replace one existing catalog while holding the production metadata lock."""
    headers = {
        "x-oss-object-acl": "public-read",
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60, must-revalidate",
    }
    if bucket.get_object(key).read() != previous:
        raise RuntimeError(f"Catalog changed before promotion: {key}")
    if previous == candidate:
        return
    try:
        bucket.put_object(key, candidate, headers=headers)
        if bucket.get_object(key).read() != candidate:
            raise RuntimeError(f"Catalog read-back mismatch: {key}")
    except Exception as publish_error:
        # A timed-out PUT may already be visible. Restore only our bytes.
        try:
            current = bucket.get_object(key).read()
            if current != previous:
                if current != candidate:
                    raise RuntimeError("catalog changed after promotion") from publish_error
                bucket.put_object(key, previous, headers=headers)
                if bucket.get_object(key).read() != previous:
                    raise RuntimeError("restored catalog bytes did not verify") from publish_error
        except Exception as recovery_error:
            raise RuntimeError(
                f"Catalog recovery requires verification for {key}: {recovery_error}"
            ) from publish_error
        raise
