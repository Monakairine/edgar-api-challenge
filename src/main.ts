import { bootstrap } from './bootstrap';
import { loadEnvFile } from './config/env-file';

loadEnvFile();
void bootstrap(process.env);
