package com.snam.party.server;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URLDecoder;
import java.nio.charset.Charset;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Timer;
import java.util.TimerTask;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Mini serveur HTTP + WebSocket sans dépendance.
 *
 * - Sert les fichiers web (écran TV et manette téléphone).
 * - Relaie les messages entre la TV (un seul client "tv") et les téléphones ("player").
 *
 * Protocole WebSocket :
 *   téléphone -> serveur : texte JSON libre, transmis à la TV sous la forme
 *                          {"t":"msg","from":"ID","data":JSON}
 *   TV -> serveur        : "ID|JSON" (un joueur) ou "*|JSON" (tous les joueurs)
 *   serveur -> TV        : {"t":"connect","id":"ID"} / {"t":"disconnect","id":"ID"}
 *   serveur -> téléphone : {"t":"notv"} quand l'écran TV n'est pas connecté
 *
 * Toute la logique de jeu tourne dans la page TV (JavaScript).
 */
public class PartyServer {

    /** Source des fichiers web (assets Android, ou dossier sur PC pour les tests). */
    public interface AssetSource {
        InputStream open(String path) throws IOException;
    }

    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    private final AssetSource assets;
    private ServerSocket serverSocket;
    private volatile boolean running;
    private int port;
    private Timer pingTimer;

    private volatile WsConn tv;
    private final ConcurrentHashMap<String, WsConn> players = new ConcurrentHashMap<String, WsConn>();

    public PartyServer(AssetSource assets) {
        this.assets = assets;
    }

    /** Démarre le serveur sur le premier port libre à partir de preferredPort. */
    public synchronized int start(int preferredPort) throws IOException {
        IOException last = null;
        for (int p = preferredPort; p < preferredPort + 20; p++) {
            try {
                ServerSocket ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new InetSocketAddress(p));
                serverSocket = ss;
                port = p;
                break;
            } catch (IOException e) {
                last = e;
            }
        }
        if (serverSocket == null) throw last != null ? last : new IOException("Aucun port libre");
        running = true;

        Thread acceptThread = new Thread(new Runnable() {
            public void run() {
                acceptLoop();
            }
        }, "snam-accept");
        acceptThread.setDaemon(true);
        acceptThread.start();

        pingTimer = new Timer("snam-ping", true);
        pingTimer.schedule(new TimerTask() {
            public void run() {
                WsConn t = tv;
                if (t != null) t.sendPing();
                for (WsConn c : players.values()) c.sendPing();
            }
        }, 10000, 10000);
        return port;
    }

    public synchronized void stop() {
        running = false;
        if (pingTimer != null) pingTimer.cancel();
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
        }
        WsConn t = tv;
        if (t != null) t.close();
        for (WsConn c : players.values()) c.close();
        players.clear();
    }

    public int getPort() {
        return port;
    }

    // ------------------------------------------------------------------ HTTP

    private void acceptLoop() {
        while (running) {
            try {
                final Socket s = serverSocket.accept();
                Thread t = new Thread(new Runnable() {
                    public void run() {
                        handle(s);
                    }
                }, "snam-conn");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                if (!running) return;
            }
        }
    }

    private void handle(Socket s) {
        try {
            s.setTcpNoDelay(true);
            s.setSoTimeout(15000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null || requestLine.length() == 0) {
                s.close();
                return;
            }
            Map<String, String> headers = new HashMap<String, String>();
            String line;
            while ((line = readLine(in)) != null && line.length() > 0) {
                int i = line.indexOf(':');
                if (i > 0) headers.put(line.substring(0, i).trim().toLowerCase(Locale.ROOT), line.substring(i + 1).trim());
            }
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                s.close();
                return;
            }
            String method = parts[0];
            String target = parts[1];
            String path = target;
            String query = "";
            int q = target.indexOf('?');
            if (q >= 0) {
                path = target.substring(0, q);
                query = target.substring(q + 1);
            }
            path = URLDecoder.decode(path, "UTF-8");
            Map<String, String> params = parseQuery(query);

            if ("/ws".equals(path) && "websocket".equalsIgnoreCase(headers.get("upgrade"))) {
                handleWebSocket(s, in, out, headers, params);
                return;
            }
            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                sendSimple(out, 405, "Method Not Allowed", "text/plain", "405".getBytes(UTF8));
                s.close();
                return;
            }
            if ("/".equals(path)) {
                String resp = "HTTP/1.1 302 Found\r\nLocation: /phone/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                out.write(resp.getBytes(UTF8));
                out.flush();
                s.close();
                return;
            }
            if ("/api/info".equals(path)) {
                String ip = getLocalIp();
                String json = "{\"ip\":\"" + ip + "\",\"port\":" + port + ",\"url\":\"http://" + ip + ":" + port + "/\"}";
                sendSimple(out, 200, "OK", "application/json; charset=utf-8", json.getBytes(UTF8));
                s.close();
                return;
            }
            serveStatic(out, path, "HEAD".equals(method));
            s.close();
        } catch (Exception e) {
            try {
                s.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void serveStatic(OutputStream out, String path, boolean headOnly) throws IOException {
        if (path.contains("..") || path.contains("\\")) {
            sendSimple(out, 403, "Forbidden", "text/plain", "403".getBytes(UTF8));
            return;
        }
        if (path.endsWith("/")) path = path + "index.html";
        if (path.startsWith("/")) path = path.substring(1);
        byte[] body;
        InputStream is = null;
        try {
            is = assets.open("web/" + path);
            body = readAll(is);
        } catch (IOException e) {
            sendSimple(out, 404, "Not Found", "text/plain", "404".getBytes(UTF8));
            return;
        } finally {
            if (is != null) try {
                is.close();
            } catch (IOException ignored) {
            }
        }
        String head = "HTTP/1.1 200 OK\r\nContent-Type: " + mime(path) + "\r\nContent-Length: " + body.length
                + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
        out.write(head.getBytes(UTF8));
        if (!headOnly) out.write(body);
        out.flush();
    }

    private static void sendSimple(OutputStream out, int code, String status, String type, byte[] body) throws IOException {
        String head = "HTTP/1.1 " + code + " " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length
                + "\r\nCache-Control: no-cache\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n";
        out.write(head.getBytes(UTF8));
        out.write(body);
        out.flush();
    }

    private static String mime(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) return "text/html; charset=utf-8";
        if (p.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (p.endsWith(".css")) return "text/css; charset=utf-8";
        if (p.endsWith(".json")) return "application/json; charset=utf-8";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".ogg")) return "audio/ogg";
        if (p.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    // ------------------------------------------------------------- WebSocket

    private void handleWebSocket(Socket s, InputStream in, OutputStream out, Map<String, String> headers,
                                 Map<String, String> params) throws Exception {
        String key = headers.get("sec-websocket-key");
        if (key == null) {
            s.close();
            return;
        }
        MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
        String accept = base64(sha1.digest((key + WS_GUID).getBytes(UTF8)));
        String resp = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
                + accept + "\r\n\r\n";
        out.write(resp.getBytes(UTF8));
        out.flush();
        // Le serveur envoie un ping toutes les 10 s : sans réponse pendant 35 s, la connexion est considérée morte.
        s.setSoTimeout(35000);

        String role = params.get("role");
        final WsConn conn = new WsConn(s, in, out);

        if ("tv".equals(role)) {
            WsConn old = tv;
            tv = conn;
            if (old != null) old.close();
            // Annonce à la TV tous les joueurs déjà connectés.
            for (String id : new ArrayList<String>(players.keySet())) {
                conn.sendText("{\"t\":\"connect\",\"id\":\"" + id + "\"}");
            }
            conn.readLoop(new MessageHandler() {
                public void onText(String msg) {
                    routeFromTv(msg);
                }
            });
            if (tv == conn) {
                tv = null;
                for (WsConn c : players.values()) c.sendText("{\"t\":\"notv\"}");
            }
        } else {
            final String id = sanitizeId(params.get("id"));
            if (id == null) {
                conn.close();
                return;
            }
            WsConn old = players.put(id, conn);
            if (old != null) old.close();
            WsConn t = tv;
            if (t != null) t.sendText("{\"t\":\"connect\",\"id\":\"" + id + "\"}");
            else conn.sendText("{\"t\":\"notv\"}");

            conn.readLoop(new MessageHandler() {
                public void onText(String msg) {
                    WsConn t2 = tv;
                    if (t2 != null) t2.sendText("{\"t\":\"msg\",\"from\":\"" + id + "\",\"data\":" + msg + "}");
                    else conn.sendText("{\"t\":\"notv\"}");
                }
            });
            // Ne retire le joueur que si c'est toujours cette connexion (sinon il s'est reconnecté).
            if (players.remove(id, conn)) {
                WsConn t3 = tv;
                if (t3 != null) t3.sendText("{\"t\":\"disconnect\",\"id\":\"" + id + "\"}");
            }
        }
    }

    private void routeFromTv(String msg) {
        int bar = msg.indexOf('|');
        if (bar <= 0) return;
        String to = msg.substring(0, bar);
        String data = msg.substring(bar + 1);
        if ("*".equals(to)) {
            for (WsConn c : players.values()) c.sendText(data);
        } else {
            WsConn c = players.get(to);
            if (c != null) c.sendText(data);
        }
    }

    private interface MessageHandler {
        void onText(String msg);
    }

    /** Une connexion WebSocket (frames RFC 6455, côté serveur). */
    private static class WsConn {
        final Socket socket;
        final InputStream in;
        final OutputStream out;
        volatile boolean closed;

        WsConn(Socket socket, InputStream in, OutputStream out) {
            this.socket = socket;
            this.in = in;
            this.out = out;
        }

        void readLoop(MessageHandler handler) {
            ByteArrayOutputStream message = new ByteArrayOutputStream();
            int messageOpcode = 0;
            try {
                while (!closed) {
                    int b0 = in.read();
                    if (b0 < 0) break;
                    int b1 = in.read();
                    if (b1 < 0) break;
                    boolean fin = (b0 & 0x80) != 0;
                    int opcode = b0 & 0x0F;
                    boolean masked = (b1 & 0x80) != 0;
                    long len = b1 & 0x7F;
                    if (len == 126) {
                        len = ((readByte() & 0xFF) << 8) | (readByte() & 0xFF);
                    } else if (len == 127) {
                        len = 0;
                        for (int i = 0; i < 8; i++) len = (len << 8) | (readByte() & 0xFF);
                    }
                    if (len > 4 * 1024 * 1024) break; // message trop gros
                    byte[] mask = new byte[4];
                    if (masked) readFully(mask);
                    byte[] payload = new byte[(int) len];
                    readFully(payload);
                    if (masked) for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];

                    if (opcode == 0x8) { // close
                        break;
                    } else if (opcode == 0x9) { // ping
                        sendFrame(0xA, payload);
                    } else if (opcode == 0xA) { // pong
                        // rien
                    } else if (opcode == 0x1 || opcode == 0x2 || opcode == 0x0) {
                        if (opcode != 0) {
                            messageOpcode = opcode;
                            message.reset();
                        }
                        message.write(payload);
                        if (fin) {
                            if (messageOpcode == 0x1) {
                                String text = new String(message.toByteArray(), UTF8);
                                try {
                                    handler.onText(text);
                                } catch (Exception ignored) {
                                }
                            }
                            message.reset();
                        }
                    }
                }
            } catch (SocketTimeoutException e) {
                // pas de réponse : connexion morte
            } catch (IOException e) {
                // déconnexion
            }
            close();
        }

        private int readByte() throws IOException {
            int b = in.read();
            if (b < 0) throw new IOException("EOF");
            return b;
        }

        private void readFully(byte[] buf) throws IOException {
            int off = 0;
            while (off < buf.length) {
                int n = in.read(buf, off, buf.length - off);
                if (n < 0) throw new IOException("EOF");
                off += n;
            }
        }

        void sendText(String text) {
            sendFrame(0x1, text.getBytes(UTF8));
        }

        void sendPing() {
            sendFrame(0x9, new byte[0]);
        }

        synchronized void sendFrame(int opcode, byte[] payload) {
            if (closed) return;
            try {
                int len = payload.length;
                byte[] head;
                if (len < 126) {
                    head = new byte[]{(byte) (0x80 | opcode), (byte) len};
                } else if (len < 65536) {
                    head = new byte[]{(byte) (0x80 | opcode), 126, (byte) (len >> 8), (byte) len};
                } else {
                    head = new byte[10];
                    head[0] = (byte) (0x80 | opcode);
                    head[1] = 127;
                    for (int i = 0; i < 8; i++) head[9 - i] = (byte) ((long) len >> (8 * i));
                }
                out.write(head);
                out.write(payload);
                out.flush();
            } catch (IOException e) {
                close();
            }
        }

        void close() {
            if (closed) return;
            synchronized (this) {
                if (!closed) {
                    try {
                        out.write(new byte[]{(byte) 0x88, 0});
                        out.flush();
                    } catch (IOException ignored) {
                    }
                }
                closed = true;
            }
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    // ---------------------------------------------------------------- Outils

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) >= 0) {
            if (c == '\n') break;
            if (c != '\r') buf.write(c);
            if (buf.size() > 8192) throw new IOException("Ligne trop longue");
        }
        if (c < 0 && buf.size() == 0) return null;
        return new String(buf.toByteArray(), UTF8);
    }

    private static byte[] readAll(InputStream is) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
        return bos.toByteArray();
    }

    private static Map<String, String> parseQuery(String q) {
        Map<String, String> m = new HashMap<String, String>();
        if (q == null || q.length() == 0) return m;
        for (String kv : q.split("&")) {
            int i = kv.indexOf('=');
            try {
                if (i > 0) m.put(URLDecoder.decode(kv.substring(0, i), "UTF-8"), URLDecoder.decode(kv.substring(i + 1), "UTF-8"));
                else m.put(URLDecoder.decode(kv, "UTF-8"), "");
            } catch (Exception ignored) {
            }
        }
        return m;
    }

    private static String sanitizeId(String id) {
        if (id == null) return null;
        if (!id.matches("[A-Za-z0-9_-]{1,40}")) return null;
        return id;
    }

    private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    static String base64(byte[] data) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < data.length; i += 3) {
            int b = (data[i] & 0xFF) << 16;
            if (i + 1 < data.length) b |= (data[i + 1] & 0xFF) << 8;
            if (i + 2 < data.length) b |= (data[i + 2] & 0xFF);
            sb.append(B64[(b >> 18) & 63]);
            sb.append(B64[(b >> 12) & 63]);
            sb.append(i + 1 < data.length ? B64[(b >> 6) & 63] : '=');
            sb.append(i + 2 < data.length ? B64[b & 63] : '=');
        }
        return sb.toString();
    }

    /** Adresse IPv4 locale (Wi-Fi / Ethernet) à afficher sur la TV. */
    public static String getLocalIp() {
        String fallback = "127.0.0.1";
        try {
            List<NetworkInterface> ifaces = Collections.list(NetworkInterface.getNetworkInterfaces());
            String best = null;
            int bestScore = -1;
            for (NetworkInterface ni : ifaces) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                String name = ni.getName().toLowerCase(Locale.ROOT);
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
                    String ip = a.getHostAddress();
                    int score = 0;
                    if (a.isSiteLocalAddress()) score += 10;
                    if (ip.startsWith("192.168.")) score += 5;
                    if (name.startsWith("wlan") || name.startsWith("eth") || name.startsWith("en") || name.startsWith("wl")) score += 3;
                    if (name.contains("p2p") || name.contains("rmnet") || name.contains("docker") || name.contains("tun")) score -= 20;
                    if (score > bestScore) {
                        bestScore = score;
                        best = ip;
                    }
                }
            }
            if (best != null) return best;
        } catch (Exception ignored) {
        }
        return fallback;
    }
}
