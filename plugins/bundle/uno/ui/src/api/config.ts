import { getHost } from "../core/runtime";
export const getApiUrl = (path: string) => getHost().getApiUrl(path);
export const getApiToken = () => getHost().getApiToken();
export function isAuthStorageChange(event: StorageEvent, token: string) {
  if (event.storageArea && event.storageArea !== window.localStorage)
    return false;
  return (
    event.key === "qwenpaw_auth_token" ||
    (event.key === null && (!token || token !== getApiToken()))
  );
}
