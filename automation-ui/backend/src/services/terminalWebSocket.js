// @ts-check
// @ts-ignore
const { WebSocketServer, WebSocket } = require('ws');
const { terminalService, resolveSafeCwd } = require('./terminalService');
const { ROOT_DIR } = require('../config');

/**
 * Validates the connection origin for localhost/127.0.0.1.
 * @param {string | undefined} origin
 * @returns {boolean}
 */
function isAllowedOrigin(origin) {
  if (!origin) return true; // Direct local connections may not send origin
  try {
    const url = new URL(origin);
    return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url.host);
  } catch {
    return false;
  }
}

/**
 * Attaches the interactive terminal WebSocket server onto the HTTP server.
 * Supports persistent sessions across client reloads and network reconnects.
 *
 * @param {import('http').Server} server
 */
function setupTerminalWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const host = request.headers.host || '127.0.0.1';
    let pathname = '';
    try {
      const parsedUrl = new URL(request.url || '', `http://${host}`);
      pathname = parsedUrl.pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === '/api/terminal/ws') {
      if (!isAllowedOrigin(request.headers.origin)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (/** @type {any} */ ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (/** @type {any} */ ws) => {
    /**
     * Map of active subscriptions for this WebSocket connection.
     * key: sessionId -> { onData: Function, onExit: Function }
     * @type {Map<string, { onData: (data: string) => void, onExit: (exitCode: number) => void }>}
     */
    const socketSubscriptions = new Map();

    /**
     * Safe message dispatcher to client
     * @param {Object} msg
     */
    const send = (msg) => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify(msg));
        } catch (err) {
          console.error('[TerminalWS] Failed to send message to client:', err);
        }
      }
    };

    ws.on('message', (/** @type {any} */ raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        const { type } = msg;

        switch (type) {
          // Spawn a new independent PowerShell session
          case 'create': {
            const { cwd, cols, rows, title } = msg;
            const targetCwd = resolveSafeCwd(cwd);

            const onData = (/** @type {string} */ data) => {
              send({
                type: 'output',
                sessionId: session.id,
                data,
              });
            };

            const onExit = (/** @type {number} */ exitCode) => {
              socketSubscriptions.delete(session.id);
              send({
                type: 'exit',
                sessionId: session.id,
                exitCode,
              });
            };

            const session = terminalService.createSession(
              { cwd: targetCwd, cols, rows, title },
              onData,
              onExit
            );

            socketSubscriptions.set(session.id, { onData, onExit });

            send({
              type: 'created',
              session: {
                id: session.id,
                pid: session.pid,
                shell: session.shell,
                cwd: session.cwd,
                title: session.title,
                status: session.status,
                defaultRoot: ROOT_DIR,
              },
              buffer: '',
            });
            break;
          }

          // Reattach to an existing persistent session across page refresh
          case 'attach': {
            const { sessionId, cols, rows } = msg;
            if (!sessionId) {
              send({ type: 'attach_failed', reason: 'Missing sessionId parameter' });
              break;
            }

            // Cleanup any existing subscription for this sessionId on this socket
            if (socketSubscriptions.has(sessionId)) {
              const existing = socketSubscriptions.get(sessionId);
              if (existing) {
                terminalService.unsubscribe(sessionId, existing.onData, existing.onExit);
              }
              socketSubscriptions.delete(sessionId);
            }

            const onData = (/** @type {string} */ data) => {
              send({
                type: 'output',
                sessionId,
                data,
              });
            };

            const onExit = (/** @type {number} */ exitCode) => {
              socketSubscriptions.delete(sessionId);
              send({
                type: 'exit',
                sessionId,
                exitCode,
              });
            };

            const result = terminalService.subscribe(sessionId, onData, onExit);
            if (!result) {
              send({
                type: 'attach_failed',
                sessionId,
                reason: 'Session not found or already terminated',
              });
              break;
            }

            socketSubscriptions.set(sessionId, { onData, onExit });

            send({
              type: 'attached',
              session: {
                id: result.session.id,
                pid: result.session.pid,
                shell: result.session.shell,
                cwd: result.session.cwd,
                title: result.session.title,
                status: result.session.status,
                exitCode: result.session.exitCode,
                createdAt: result.session.createdAt,
                defaultRoot: ROOT_DIR,
              },
              buffer: result.buffer,
            });
            break;
          }

          // Forward raw keystrokes/data to PTY process
          case 'input': {
            const { sessionId, data } = msg;
            if (sessionId && typeof data === 'string') {
              terminalService.writeToSession(sessionId, data);
            }
            break;
          }

          // Resize PTY dimensions
          case 'resize': {
            const { sessionId, cols, rows } = msg;
            if (sessionId) {
              terminalService.resizeSession(sessionId, cols, rows);
            }
            break;
          }

          // Explicit user close / delete tab
          case 'close': {
            const { sessionId } = msg;
            if (sessionId) {
              if (socketSubscriptions.has(sessionId)) {
                const sub = socketSubscriptions.get(sessionId);
                if (sub) {
                  terminalService.unsubscribe(sessionId, sub.onData, sub.onExit);
                }
                socketSubscriptions.delete(sessionId);
              }
              terminalService.killSession(sessionId);
              send({
                type: 'closed',
                sessionId,
              });
            }
            break;
          }

          // Clear session buffer
          case 'clear': {
            const { sessionId } = msg;
            if (sessionId) {
              terminalService.clearBuffer(sessionId);
            }
            break;
          }

          // List all running sessions
          case 'list': {
            send({
              type: 'sessions',
              sessions: terminalService.listSessions(),
              defaultRoot: ROOT_DIR,
            });
            break;
          }

          case 'ping': {
            send({ type: 'pong' });
            break;
          }

          default:
            send({ type: 'error', message: `Unknown terminal message type: "${type}"` });
        }
      } catch (err) {
        console.error('[TerminalWS] Error handling message:', err);
        send({ type: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    });

    ws.on('close', () => {
      // Detach listeners from sessions without killing the underlying PTY processes!
      for (const [sessionId, { onData, onExit }] of socketSubscriptions.entries()) {
        terminalService.unsubscribe(sessionId, onData, onExit);
      }
      socketSubscriptions.clear();
    });

    ws.on('error', (/** @type {any} */ err) => {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn('[TerminalWS] Socket error:', errMsg);
    });
  });

  return wss;
}

module.exports = {
  setupTerminalWebSocket,
};
