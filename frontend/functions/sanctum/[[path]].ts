import { PagesContext, proxyToBackend } from '../_proxy';

export const onRequest = (context: PagesContext): Promise<Response> => proxyToBackend(context);
