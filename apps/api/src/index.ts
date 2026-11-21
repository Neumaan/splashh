import { loadApiEnv } from "./env";

// Boot fails here, before a server or a connection exists, with key names only.
loadApiEnv();
