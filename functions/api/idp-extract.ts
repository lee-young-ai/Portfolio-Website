/// <reference path="../../worker-configuration.d.ts" />
import { handleIdpRequest, type IdpEnv } from '../../src/server/idp-handler';

export const onRequestPost: PagesFunction<IdpEnv> = (ctx) =>
  handleIdpRequest(ctx.request, ctx.env, ctx.waitUntil.bind(ctx));
