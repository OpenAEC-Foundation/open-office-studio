import { lettertypenInDocument } from "./inventaris";

self.onmessage = (bericht: MessageEvent<Uint8Array>) => {
  self.postMessage(lettertypenInDocument(bericht.data));
};
