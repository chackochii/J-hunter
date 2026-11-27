// Transient messages, provided by <ToastProvider> (src/providers/ToastProvider.jsx).
// Returns { toast(message, { tone, action, duration }), dismiss(id) }.

import { createContext, useContext } from 'react';

export const ToastContext = createContext(null);

export const useToast = () => useContext(ToastContext);
