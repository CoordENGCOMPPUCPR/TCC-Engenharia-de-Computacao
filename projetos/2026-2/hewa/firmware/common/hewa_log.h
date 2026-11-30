#pragma once

// Sem uma flag de compilacao explicita, preserva todos os logs. Esse e o
// comportamento usado pelo botao Upload da Arduino IDE.
#define HEWA_LOG_PROFILE_SILENT 0
#define HEWA_LOG_PROFILE_PRODUCTION 1
#define HEWA_LOG_PROFILE_FULL 2

#ifndef HEWA_LOG_PROFILE
#define HEWA_LOG_PROFILE HEWA_LOG_PROFILE_FULL
#endif

#if HEWA_LOG_PROFILE < HEWA_LOG_PROFILE_SILENT || \
    HEWA_LOG_PROFILE > HEWA_LOG_PROFILE_FULL
#error "HEWA_LOG_PROFILE invalido. Use SILENT, PRODUCTION ou FULL."
#endif

void log_message(const char *message);
void hewa_log_printf(const char *format, ...);

#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_PRODUCTION
#define HEWA_LOG_PRODUCTION(message) log_message(message)
#define HEWA_LOG_PRODUCTIONF(...) hewa_log_printf(__VA_ARGS__)
#define HEWA_LOG_ACK(message) log_message(message)
#define HEWA_LOG_ACKF(...) hewa_log_printf(__VA_ARGS__)
#else
#define HEWA_LOG_PRODUCTION(message) ((void)0)
#define HEWA_LOG_PRODUCTIONF(...) ((void)0)
#define HEWA_LOG_ACK(message) ((void)0)
#define HEWA_LOG_ACKF(...) ((void)0)
#endif

#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
#define HEWA_LOG_FULL(message) log_message(message)
#define HEWA_LOG_FULLF(...) hewa_log_printf(__VA_ARGS__)
#else
#define HEWA_LOG_FULL(message) ((void)0)
#define HEWA_LOG_FULLF(...) ((void)0)
#endif
