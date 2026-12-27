import {
  GetFlowTemplateRequestQuery,
  CreateFlowRequest,
  FlowOperationRequest,
  FlowOperationType,
  isNil,
  FlowVersion,
  FlowVersionMetadata,
  GetFlowQueryParamsRequest,
  ListFlowVersionRequest,
  ListFlowsRequest,
  PopulatedFlow,
  SharedTemplate,
  SeekPage,
  CountFlowsRequest,
} from '@aiqadam/shared';
import { toast } from 'sonner';

import { UNSAVED_CHANGES_TOAST } from '@/components/ui/sonner';
import { api } from '@/lib/api';

export const flowsApi = {
  list(request: ListFlowsRequest): Promise<SeekPage<PopulatedFlow>> {
    return api.get<SeekPage<PopulatedFlow>>('/v1/flows', request);
  },
  create(request: CreateFlowRequest) {
    return api.post<PopulatedFlow>('/v1/flows', request);
  },
  async duplicate({
    flow,
    version,
  }: DuplicateFlowParams): Promise<PopulatedFlow> {
    const displayName = `${version.displayName} - Copy`;
    const copy = await flowsApi.create({
      displayName,
      projectId: flow.projectId,
      folderId: flow.folderId ?? undefined,
    });
    return flowsApi.update(copy.id, {
      type: FlowOperationType.IMPORT_FLOW,
      copyErrorHandlerFromVersionId: isNil(version.errorHandlerExternalId)
        ? undefined
        : version.id,
      request: {
        displayName,
        trigger: version.trigger,
        schemaVersion: version.schemaVersion,
        notes: version.notes,
        localeSource: version.localeSource,
      },
    });
  },
  update(
    flowId: string,
    request: FlowOperationRequest,
    showErrorToast = false,
  ) {
    return api
      .post<PopulatedFlow>(`/v1/flows/${flowId}`, request)
      .catch((error) => {
        if (showErrorToast) {
          toast.error(UNSAVED_CHANGES_TOAST.title, {
            description: UNSAVED_CHANGES_TOAST.description,
            duration: UNSAVED_CHANGES_TOAST.duration,
            id: UNSAVED_CHANGES_TOAST.id,
          });
        }
        throw error;
      });
  },
  getTemplate(flowId: string, request: GetFlowTemplateRequestQuery) {
    return api.get<SharedTemplate>(`/v1/flows/${flowId}/template`, {
      params: request,
    });
  },
  get(
    flowId: string,
    request?: GetFlowQueryParamsRequest,
  ): Promise<PopulatedFlow> {
    return api.get<PopulatedFlow>(`/v1/flows/${flowId}`, request);
  },
  listVersions(
    flowId: string,
    request: ListFlowVersionRequest,
  ): Promise<SeekPage<FlowVersionMetadata>> {
    return api.get<SeekPage<FlowVersion>>(
      `/v1/flows/${flowId}/versions`,
      request,
    );
  },
  delete(flowId: string) {
    return api.delete<void>(`/v1/flows/${flowId}`);
  },
  count(query: CountFlowsRequest) {
    return api.get<number>('/v1/flows/count', query);
  },
};

type DuplicateFlowParams = {
  flow: Pick<PopulatedFlow, 'projectId' | 'folderId'>;
  version: Pick<
    FlowVersion,
    | 'id'
    | 'displayName'
    | 'trigger'
    | 'schemaVersion'
    | 'notes'
    | 'localeSource'
    | 'errorHandlerExternalId'
  >;
};
