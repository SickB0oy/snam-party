import com.snam.party.server.PartyServer;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Lance le serveur sur PC pour tester sans Android : ouvre http://localhost:8080/tv/ et http://localhost:8080/phone/ */
public class DevServer {
    public static void main(String[] args) throws Exception {
        final File root = new File(args.length > 0 ? args[0] : "app/src/main/assets");
        PartyServer server = new PartyServer(new PartyServer.AssetSource() {
            public InputStream open(String path) throws IOException {
                return new FileInputStream(new File(root, path));
            }
        });
        int port = server.start(8080);
        System.out.println("Snam Party dev : TV http://localhost:" + port + "/tv/   Téléphone http://" + PartyServer.getLocalIp() + ":" + port + "/phone/");
        Thread.currentThread().join();
    }
}
