#ifndef WEARABLE_SM_H
#define WEARABLE_SM_H

#include "sm.h"

STATE(wearable_init);
STATE(wearable_sensors_init);
STATE(wearable_storage_init);
STATE(wearable_radio_init);
STATE(wearable_monitoring);
STATE(wearable_wait_ack);
STATE(wearable_error);

#endif // WEARABLE_SM_H
