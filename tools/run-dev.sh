#!/bin/sh
# Lance le serveur Snam Party sur ton PC (Java 8+ requis), sans Android.
set -e
cd "$(dirname "$0")/.."
mkdir -p tools/out
javac -d tools/out app/src/main/java/com/snam/party/server/PartyServer.java tools/DevServer.java
java -cp tools/out DevServer app/src/main/assets
