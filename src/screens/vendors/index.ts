import type { ScreenModule } from '../registry';
import VendorComparePage from './VendorComparePage.svelte';
import VendorPage from './VendorPage.svelte';
import VendorsScreen from './VendorsScreen.svelte';

export const vendorsModule: ScreenModule = {
  root: VendorsScreen,
  pages: {
    vendor: VendorPage,
    vendorCompare: VendorComparePage,
  },
};
