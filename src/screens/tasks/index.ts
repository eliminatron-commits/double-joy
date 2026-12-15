import type { ScreenModule } from '../registry';
import TasksScreen from './TasksScreen.svelte';

export const tasksModule: ScreenModule = {
  root: TasksScreen,
  pages: {},
};
