import {vi} from 'vitest';
import {randomUUID} from 'node:crypto';
vi.mock('expo-crypto',()=>({randomUUID}));
