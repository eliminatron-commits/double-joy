import type { ScreenModule } from '../registry';
import BudgetItemPage from './BudgetItemPage.svelte';
import BudgetScreen from './BudgetScreen.svelte';
import ForecastPage from './ForecastPage.svelte';

export const budgetModule: ScreenModule = {
  root: BudgetScreen,
  pages: {
    budgetItem: BudgetItemPage,
    forecast: ForecastPage,
  },
};
