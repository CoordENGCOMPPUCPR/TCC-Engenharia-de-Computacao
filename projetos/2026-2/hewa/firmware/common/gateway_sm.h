#ifndef GATEWAY_SM_H
#define GATEWAY_SM_H

#include "sm.h"

STATE(gateway_init);
STATE(gateway_wifi_setup);
STATE(gateway_activation);
STATE(gateway_time_sync);
STATE(gateway_esp_now_init);
STATE(gateway_wait_telemetry);
STATE(gateway_send_telemetry);
STATE(gateway_error);

#endif // GATEWAY_SM_H
