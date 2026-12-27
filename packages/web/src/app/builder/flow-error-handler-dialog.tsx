import {
  FlowOperationType,
  FlowStatus,
  FlowVersionState,
  isFlowErrorTrigger,
} from '@aiqadam/shared';
import { useQuery } from '@tanstack/react-query';
import { t } from 'i18next';
import { useId, useState } from 'react';

import { TextWithTooltip } from '@/components/custom/text-with-tooltip';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { flowsApi } from '@/features/flows/api/flows-api';
import { seekPageUtils } from '@/lib/seek-page-utils';

import { useBuilderStateContext } from './builder-hooks';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function FlowErrorHandlerDialog({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <FlowErrorHandlerForm
          key={open ? 'open' : 'closed'}
          onOpenChange={onOpenChange}
        />
      </DialogContent>
    </Dialog>
  );
}

function FlowErrorHandlerForm({ onOpenChange }: Pick<Props, 'onOpenChange'>) {
  const id = useId();
  const { flow, flowVersion, applyOperation, queueHalted } =
    useBuilderStateContext((state) => ({
      flow: state.flow,
      flowVersion: state.flowVersion,
      applyOperation: state.applyOperation,
      queueHalted: state.queueHalted,
    }));
  const initial = flowVersion.errorHandlerExternalId ?? null;
  const [selected, setSelected] = useState(initial);
  const [saving, setSaving] = useState(false);
  const {
    data: choices = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['flows', flow.projectId, 'error-handlers', flow.id],
    queryFn: async () => {
      const { data } = await seekPageUtils.listAll((page) =>
        flowsApi.list({
          ...page,
          projectId: flow.projectId,
          versionState: FlowVersionState.LOCKED,
        }),
      );
      return data
        .filter(
          (candidate) =>
            candidate.id !== flow.id &&
            candidate.projectId === flow.projectId &&
            candidate.version.state === FlowVersionState.LOCKED &&
            candidate.publishedVersionId === candidate.version.id &&
            isFlowErrorTrigger(candidate.version.trigger),
        )
        .map(({ externalId, status, version }) => ({
          externalId,
          name: version.displayName,
          inactive: status !== FlowStatus.ENABLED,
        }));
    },
  });
  const selectedFlow = choices.find((item) => item.externalId === selected);
  const unavailable = selected !== null && !selectedFlow;
  const canSave =
    !isPending &&
    !isError &&
    !saving &&
    !queueHalted &&
    initial !== selected &&
    !unavailable &&
    !selectedFlow?.inactive;
  const save = () => {
    if (!canSave) return;
    setSaving(true);
    applyOperation(
      {
        type: FlowOperationType.UPDATE_ERROR_HANDLER,
        request: { errorHandlerExternalId: selected },
      },
      () => onOpenChange(false),
      () => setSaving(false),
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('Error workflow')}</DialogTitle>
        <DialogDescription>
          {t(
            'Choose a flow to run when a production run fails. Publish this flow to apply the change.',
          )}
        </DialogDescription>
      </DialogHeader>
      {isError ? (
        <Alert variant="destructive">
          <AlertDescription>
            {t('Could not load error workflows.')}
            <Button type="button" variant="link" onClick={() => refetch()}>
              {t('Retry')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid min-w-0 gap-2">
          <Label htmlFor={id}>{t('Flow')}</Label>
          <Select
            value={selected === null ? 'none' : 'flow:' + selected}
            onValueChange={(value) =>
              setSelected(value === 'none' ? null : value.slice('flow:'.length))
            }
            disabled={isPending || saving || queueHalted}
          >
            <SelectTrigger id={id} aria-label={t('Flow')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t('None')}</SelectItem>
              {unavailable && (
                <SelectItem value={'flow:' + selected} disabled>
                  {isPending ? t('Loading...') : t('Flow not found')}
                </SelectItem>
              )}
              {choices.map(({ externalId, name, inactive }) => {
                const label = inactive
                  ? t('{name} (inactive)', { name })
                  : name;
                return (
                  <SelectItem
                    key={externalId}
                    value={'flow:' + externalId}
                    disabled={inactive}
                    textValue={label}
                  >
                    <TextWithTooltip tooltipMessage={label}>
                      <span className="block max-w-[var(--radix-select-trigger-width)] truncate">
                        {label}
                      </span>
                    </TextWithTooltip>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {!isPending && choices.every((item) => item.inactive) && (
            <p className="text-sm text-muted-foreground">
              {t(
                'Publish and enable a flow with the Flow Error trigger in this project.',
              )}
            </p>
          )}
        </div>
      )}
      {queueHalted && (
        <Alert variant="destructive">
          <AlertDescription>
            {t('This change was not saved. Refresh the page to try again.')}
          </AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {t('Cancel')}
          </Button>
        </DialogClose>
        <Button
          type="button"
          loading={saving}
          disabled={!canSave}
          onClick={save}
        >
          {t('Save')}
        </Button>
      </DialogFooter>
    </>
  );
}
