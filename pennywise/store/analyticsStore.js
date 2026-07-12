import { create } from 'zustand';
import * as api from '../api/analytics.api';

const useAnalyticsStore = create((set, get) => ({
  sellerOverview: null,
  sellerRevenue: [],
  sellerTopProducts: [],
  sellerDiscovery: null,
  sellerTrust: null,

  adminOverview: null,
  adminUserActivity: [],
  adminPlatformGrowth: null,
  adminProductDiscovery: null,
  adminAI: null,
  
  isLoading: false,
  error: null,

  fetchSellerAnalytics: async () => {
    set({ isLoading: true, error: null });
    try {
      const [overview, revenue, topProducts, discovery, trust] = await Promise.all([
        api.getSellerOverview(),
        api.getSellerRevenue('monthly'),
        api.getSellerTopProducts(),
        api.getSellerDiscovery(),
        api.getSellerTrust()
      ]);
      set({
        sellerOverview: overview.data,
        sellerRevenue: revenue.data,
        sellerTopProducts: topProducts.data,
        sellerDiscovery: discovery.data,
        sellerTrust: trust.data,
        isLoading: false
      });
    } catch (err) {
      set({ error: err.message, isLoading: false });
    }
  },

  fetchAdminAnalytics: async () => {
    set({ isLoading: true, error: null });
    try {
      const results = await Promise.allSettled([
        api.getAdminOverview(),
        api.getAdminUserActivity(),
        api.getAdminPlatformGrowth(),
        api.getAdminProductDiscovery(),
        api.getAdminAIAnalytics ? api.getAdminAIAnalytics() : Promise.resolve({ data: {} })
      ]);

      set({
        adminOverview: results[0].status === 'fulfilled' ? results[0].value.data : null,
        adminUserActivity: results[1].status === 'fulfilled' ? results[1].value.data : [],
        adminPlatformGrowth: results[2].status === 'fulfilled' ? results[2].value.data : null,
        adminProductDiscovery: results[3].status === 'fulfilled' ? results[3].value.data : null,
        adminAI: results[4].status === 'fulfilled' ? results[4].value.data : null,
        isLoading: false
      });
    } catch (err) {
      console.error('fetchAdminAnalytics failed:', err);
      set({ error: err.message, isLoading: false });
    }
  },

  generateReport: async (type, format) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.generateAdminReport(type, format);
      set({ isLoading: false });
      return res;
    } catch (err) {
      set({ error: err.message, isLoading: false });
      throw err;
    }
  }
}));

export default useAnalyticsStore;
