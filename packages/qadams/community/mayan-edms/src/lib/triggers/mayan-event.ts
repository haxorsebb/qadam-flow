import { eventTrigger } from './trigger';

export const mayanEvent = eventTrigger({
  name: 'mayan_event',
  displayName: 'Mayan Event',
  description:
    'When an event of the selected type occurs. Returns event details without actor or target snapshots.',
  scope: 'either',
});
