// Pick the adapter: set VITE_API_URL (e.g. https://api.example.com/api) to talk to a real backend.
import { createHttpAdapter } from './http';
import { mockAdapter } from './mock';

const API = import.meta.env.VITE_API_URL;
export const messaging = API ? createHttpAdapter(API) : mockAdapter;
export const API_BASE = API || null;
