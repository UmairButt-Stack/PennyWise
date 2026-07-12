import { create } from 'zustand';
import api from '../api/client';

const useAddressStore = create((set, get) => ({
  addresses: [],
  defaultAddress: null,
  isLoading: false,
  error: null,

  fetchAddresses: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.get('/addresses');
      const addresses = response.data || [];
      const defaultAddr = addresses.find(a => a.is_default) || addresses[0] || null;
      set({ addresses, defaultAddress: defaultAddr, isLoading: false });
    } catch (error) {
      set({ error: error.message || 'Failed to fetch addresses', isLoading: false });
    }
  },

  addAddress: async (addressData) => {
    set({ isLoading: true, error: null });
    try {
      await api.post('/addresses', addressData);
      await get().fetchAddresses();
    } catch (error) {
      set({ error: error.message || 'Failed to add address', isLoading: false });
    }
  },

  updateAddress: async (id, addressData) => {
    set({ isLoading: true, error: null });
    try {
      await api.put(`/addresses/${id}`, addressData);
      await get().fetchAddresses();
    } catch (error) {
      set({ error: error.message || 'Failed to update address', isLoading: false });
    }
  },

  deleteAddress: async (id) => {
    set({ isLoading: true, error: null });
    try {
      await api.delete(`/addresses/${id}`);
      await get().fetchAddresses();
    } catch (error) {
      set({ error: error.message || 'Failed to delete address', isLoading: false });
    }
  },

  setDefaultAddress: async (id) => {
    set({ isLoading: true, error: null });
    try {
      await api.put(`/addresses/${id}`, { is_default: true });
      await get().fetchAddresses();
    } catch (error) {
      set({ error: error.message || 'Failed to set default address', isLoading: false });
    }
  }
}));

export default useAddressStore;
