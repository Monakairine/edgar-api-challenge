import type { Snapshot } from './snapshot';

// The only way endpoints read data. A request calls current() once and reads
// everything from that snapshot, so a refresh can't mix old and new data.
export abstract class FilingStore {
  abstract current(): Snapshot;
}
