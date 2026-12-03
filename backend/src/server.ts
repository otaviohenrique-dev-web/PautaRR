import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app, store } = createApp(config);

if (config.sessionSecretGenerated) {
  console.warn('[aviso] SESSION_SECRET não definido: usando um segredo temporário (sessões caem ao reiniciar). Defina-o em produção.');
}
if (!config.frontendDist) {
  console.warn('[aviso] Build do frontend não encontrado (frontend/dist). Só a API está disponível. Rode "npm run build" em frontend/.');
}
if (!config.demoMode) {
  console.warn('[aviso] DEMO_MODE desligado: a conta de demonstração e o acesso rápido estão desativados.');
}

// Descarta cópias de sessões expiradas periodicamente.
const sweeper = setInterval(() => store.sweep(), 5 * 60_000);
sweeper.unref();

const server = app.listen(config.port, config.host, () => {
  console.log(`Pauta RR ouvindo em http://${config.host}:${config.port} (NODE_ENV=${config.nodeEnv}, DEMO_MODE=${config.demoMode})`);
  if (config.publicOrigin) console.log(`Endereço público: ${config.publicOrigin}`);
});

function shutdown(signal: string): void {
  console.log(`${signal} recebido, encerrando…`);
  clearInterval(sweeper);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
