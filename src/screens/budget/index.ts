import type { ScreenModule } from '../registry';
import BudgetItemPage from './BudgetItemPage.svelte';
import BudgetScreen from './BudgetScreen.svelte';

export const budgetModule: ScreenModule = {
  root: BudgetScreen,
  pages: {
    budgetItem: BudgetItemPage,
  },
};
