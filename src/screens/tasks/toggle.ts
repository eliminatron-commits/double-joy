// Haken setzen und nehmen. Eine Aufgabe kann auch erledigt sein, weil die Daten es zeigen; `toggled` merkt sich dann,
// dass jemand es anders will.

import { store } from '../../lib/db/store.svelte';
import { toggled, type PlannedTask } from '../../lib/model/task-standing';

/** Das Ergebnis macht es rückgängig. */
export function toggleTask(task: PlannedTask): () => void {
  const { done = false, own } = store.get('task', task.id) ?? {};
  void store.update('task', task.id, toggled(task));
  return () => void store.update('task', task.id, { done, own });
}
