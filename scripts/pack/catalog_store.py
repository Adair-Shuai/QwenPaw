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
