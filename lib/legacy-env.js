// Imported first, so every module that reads a WARPSPEED_* setting at load time also sees one set as KOKORO_*.
import {legacyEnv} from './state-dir.js';
legacyEnv();
