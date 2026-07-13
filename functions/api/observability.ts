/// <reference path="../../worker-configuration.d.ts" />
import { handleObservabilityRequest, type ObservabilityEnv } from '../../src/server/observability-handler';

export const onRequestGet: PagesFunction<ObservabilityEnv> = (ctx) => handleObservabilityRequest(ctx.env);
