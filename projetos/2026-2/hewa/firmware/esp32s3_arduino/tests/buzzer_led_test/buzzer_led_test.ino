#include <Preferences.h>

void setup() {
  Preferences prefs;
  if (prefs.begin("hewa", false)) {
    prefs.remove("gateway_secret");
    prefs.end();
  }
}

void loop() {}