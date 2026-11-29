#include <Arduino.h>
#include <FS.h>
#include <LittleFS.h>
#include <stddef.h>
#include <string.h>

#include "config.h"
#include "../../common/hal.h"
#include "../../common/hewa_log.h"

static const char QUEUE_DATA_PATH[] = "/hewa_queue_v3.dat";
static const char QUEUE_META_A_PATH[] = "/hewa_queue_v3_a.meta";
static const char QUEUE_META_B_PATH[] = "/hewa_queue_v3_b.meta";
static const uint32_t QUEUE_META_MAGIC = 0x4857514D;
static const uint32_t QUEUE_RECORD_MAGIC = 0x48575152;
// v3 inclui os resultados individuais dos calculos de risco.
static const uint16_t QUEUE_FORMAT_VERSION = 3;

typedef struct {
  uint32_t magic;
  uint16_t version;
  uint16_t reserved;
  uint32_t capacity;
  uint32_t head;
  uint32_t tail;
  uint32_t count;
  uint32_t next_sequence;
  uint32_t generation;
  uint32_t checksum;
} QueueMetadata;

typedef struct {
  uint32_t magic;
  TelemetriaPacket packet;
  uint32_t checksum;
} QueueRecord;

// Prefixo do pacote anterior. Preserva o layout/alinhamento do registro v2.
typedef struct {
  uint32_t magic;
  uint8_t packet[offsetof(TelemetriaPacket, risk_details)];
  uint32_t checksum;
} QueueRecordV2;

static QueueMetadata queue_metadata = {};
static bool queue_ready = false;

static uint32_t calculate_checksum(const uint8_t *data, size_t length) {
  uint32_t hash = 2166136261UL;
  for (size_t i = 0; i < length; i++) {
    hash ^= data[i];
    hash *= 16777619UL;
  }
  return hash;
}

static uint32_t metadata_checksum(const QueueMetadata *metadata) {
  return calculate_checksum(
    (const uint8_t *)metadata,
    offsetof(QueueMetadata, checksum)
  );
}

static uint32_t record_checksum(const QueueRecord *record) {
  return calculate_checksum((const uint8_t *)&record->packet, sizeof(record->packet));
}

static bool read_metadata(const char *path, QueueMetadata *metadata,
  uint16_t expected_version = QUEUE_FORMAT_VERSION) {
  File file = LittleFS.open(path, "r");
  if (!file) return false;

  const size_t bytes_read = file.read((uint8_t *)metadata, sizeof(*metadata));
  file.close();

  return bytes_read == sizeof(*metadata) &&
         metadata->magic == QUEUE_META_MAGIC &&
         metadata->version == expected_version &&
         metadata->capacity == HEWA_WEARABLE_QUEUE_CAPACITY &&
         metadata->head < metadata->capacity &&
         metadata->tail < metadata->capacity &&
         metadata->count <= metadata->capacity &&
         metadata->next_sequence != 0 &&
         metadata->checksum == metadata_checksum(metadata);
}

static bool write_metadata(const QueueMetadata *metadata) {
  const char *path =
    (metadata->generation & 1U) == 0 ? QUEUE_META_A_PATH : QUEUE_META_B_PATH;
  File file = LittleFS.open(path, "w");
  if (!file) return false;

  const size_t bytes_written = file.write((const uint8_t *)metadata, sizeof(*metadata));
  file.flush();
  file.close();
  return bytes_written == sizeof(*metadata);
}

static bool commit_metadata(const QueueMetadata *next_metadata) {
  QueueMetadata committed = *next_metadata;
  committed.generation = queue_metadata.generation + 1;
  committed.checksum = metadata_checksum(&committed);

  if (!write_metadata(&committed)) return false;
  queue_metadata = committed;
  return true;
}

static bool write_record(uint32_t index, const TelemetriaPacket *pkt) {
  File file = LittleFS.open(QUEUE_DATA_PATH, LittleFS.exists(QUEUE_DATA_PATH) ? "r+" : "w+");
  if (!file) return false;

  QueueRecord record = {};
  record.magic = QUEUE_RECORD_MAGIC;
  record.packet = *pkt;
  record.checksum = record_checksum(&record);

  const size_t offset = (size_t)index * sizeof(QueueRecord);
  const bool seek_ok = file.seek(offset, SeekSet);
  const size_t bytes_written =
    seek_ok ? file.write((const uint8_t *)&record, sizeof(record)) : 0;
  file.flush();
  file.close();
  return seek_ok && bytes_written == sizeof(record);
}

static bool read_record(uint32_t index, TelemetriaPacket *pkt) {
  File file = LittleFS.open(QUEUE_DATA_PATH, "r");
  if (!file) return false;

  QueueRecord record = {};
  const size_t offset = (size_t)index * sizeof(QueueRecord);
  const bool seek_ok = file.seek(offset, SeekSet);
  const size_t bytes_read = seek_ok ? file.read((uint8_t *)&record, sizeof(record)) : 0;
  file.close();

  if (!seek_ok || bytes_read != sizeof(record) ||
      record.magic != QUEUE_RECORD_MAGIC ||
      record.checksum != record_checksum(&record)) {
    return false;
  }

  *pkt = record.packet;
  return true;
}

static bool discard_corrupted_front() {
  if (queue_metadata.count == 0) return false;

  QueueMetadata next = queue_metadata;
  next.head = (next.head + 1) % next.capacity;
  next.count--;
  if (next.count == 0) next.tail = next.head;
  return commit_metadata(&next);
}

static bool migrate_v2_queue(const QueueMetadata *legacy) {
  File old_file = LittleFS.open("/hewa_queue.dat", "r");
  if (legacy->count > 0 && !old_file) return false;
  // A copia usa arquivos novos. Interrupcoes deixam a fila v2 intacta.
  for (uint32_t i = 0; i < legacy->count; i++) {
    QueueRecordV2 record = {};
    const size_t offset = (size_t)((legacy->head + i) % legacy->capacity) * sizeof(record);
    if (!old_file.seek(offset, SeekSet) || old_file.read((uint8_t *)&record, sizeof(record)) != sizeof(record) ||
        record.magic != QUEUE_RECORD_MAGIC ||
        record.checksum != calculate_checksum(record.packet, sizeof(record.packet))) {
      old_file.close();
      HEWA_LOG_PRODUCTION("[FLASH] Migracao interrompida: registro v2 invalido; fila original preservada.");
      return false;
    }
    TelemetriaPacket packet = {};
    memcpy(&packet, record.packet, sizeof(record.packet));
    packet.risk_details.environment_level = -1;
    packet.risk_details.physiological_level = -1;
    packet.risk_details.heart_rate_level = -1;
    if (!write_record(i, &packet)) {
      old_file.close();
      return false;
    }
  }
  old_file.close();
  QueueMetadata next = *legacy;
  next.version = QUEUE_FORMAT_VERSION;
  next.head = 0;
  next.tail = legacy->count % legacy->capacity;
  next.generation++;
  next.checksum = metadata_checksum(&next);
  if (!write_metadata(&next)) return false;
  queue_metadata = next;
  HEWA_LOG_PRODUCTION("[FLASH] Fila v2 migrada para v3, preservando pacotes pendentes.");
  return true;
}

bool init_persistent_telemetry_queue() {
  if (!LittleFS.begin(true)) {
    HEWA_LOG_PRODUCTION("[FLASH] Nao foi possivel montar a particao LittleFS.");
    return false;
  }

  QueueMetadata metadata_a = {};
  QueueMetadata metadata_b = {};
  const bool valid_a = read_metadata(QUEUE_META_A_PATH, &metadata_a);
  const bool valid_b = read_metadata(QUEUE_META_B_PATH, &metadata_b);

  if (valid_a && valid_b) {
    queue_metadata =
      (int32_t)(metadata_a.generation - metadata_b.generation) > 0
        ? metadata_a
        : metadata_b;
  } else if (valid_a) {
    queue_metadata = metadata_a;
  } else if (valid_b) {
    queue_metadata = metadata_b;
  } else {
    QueueMetadata legacy_a = {};
    QueueMetadata legacy_b = {};
    const bool legacy_a_valid = read_metadata("/hewa_queue_a.meta", &legacy_a, 2);
    const bool legacy_b_valid = read_metadata("/hewa_queue_b.meta", &legacy_b, 2);
    if (legacy_a_valid || legacy_b_valid) {
      const QueueMetadata *legacy = !legacy_b_valid ||
        (legacy_a_valid && (int32_t)(legacy_a.generation - legacy_b.generation) > 0)
        ? &legacy_a : &legacy_b;
      if (!migrate_v2_queue(legacy)) return false;
    } else {
    queue_metadata.magic = QUEUE_META_MAGIC;
    queue_metadata.version = QUEUE_FORMAT_VERSION;
    queue_metadata.capacity = HEWA_WEARABLE_QUEUE_CAPACITY;
    queue_metadata.head = 0;
    queue_metadata.tail = 0;
    queue_metadata.count = 0;
    queue_metadata.next_sequence = 1;
    queue_metadata.generation = 0;
    queue_metadata.checksum = metadata_checksum(&queue_metadata);

    if (!write_metadata(&queue_metadata)) {
      HEWA_LOG_PRODUCTION("[FLASH] Nao foi possivel criar os metadados da fila.");
      return false;
    }
    }
  }

  queue_ready = true;
  HEWA_LOG_FULLF(
    "[FLASH] Fila persistente pronta: %lu/%lu pacote(s). Proxima sequencia: %lu.\n",
    (unsigned long)queue_metadata.count,
    (unsigned long)queue_metadata.capacity,
    (unsigned long)queue_metadata.next_sequence
  );
  return true;
}

uint32_t next_telemetry_sequence() {
  return queue_ready ? queue_metadata.next_sequence : 1;
}

bool enqueue_persistent_telemetry(const TelemetriaPacket *pkt) {
  if (!queue_ready || pkt == NULL) return false;
  if (queue_metadata.count >= queue_metadata.capacity) {
    HEWA_LOG_PRODUCTION("[FLASH] Fila cheia. A nova telemetria nao foi armazenada.");
    return false;
  }

  if (!write_record(queue_metadata.tail, pkt)) {
    HEWA_LOG_PRODUCTION("[FLASH] Falha ao gravar a telemetria.");
    return false;
  }

  QueueMetadata next = queue_metadata;
  next.tail = (next.tail + 1) % next.capacity;
  next.count++;
  next.next_sequence = pkt->sequencia + 1;
  if (next.next_sequence == 0) next.next_sequence = 1;

  if (!commit_metadata(&next)) {
    HEWA_LOG_PRODUCTION("[FLASH] Falha ao confirmar a gravacao da telemetria.");
    return false;
  }

  HEWA_LOG_FULLF(
    "[FLASH] Pacote #%lu armazenado. Fila: %lu/%lu.\n",
    (unsigned long)pkt->sequencia,
    (unsigned long)queue_metadata.count,
    (unsigned long)queue_metadata.capacity
  );
  return true;
}

bool has_persistent_telemetry() {
  return queue_ready && queue_metadata.count > 0;
}

bool peek_persistent_telemetry(TelemetriaPacket *pkt) {
  if (!queue_ready || pkt == NULL) return false;

  while (queue_metadata.count > 0) {
    if (read_record(queue_metadata.head, pkt)) return true;

    HEWA_LOG_PRODUCTIONF(
      "[FLASH] Registro corrompido na posicao %lu; descartando.\n",
      (unsigned long)queue_metadata.head
    );
    if (!discard_corrupted_front()) return false;
  }

  return false;
}

bool remove_persistent_telemetry() {
  if (!queue_ready || queue_metadata.count == 0) return false;

  QueueMetadata next = queue_metadata;
  next.head = (next.head + 1) % next.capacity;
  next.count--;
  if (next.count == 0) next.tail = next.head;
  return commit_metadata(&next);
}

size_t persistent_telemetry_count() {
  return queue_ready ? queue_metadata.count : 0;
}
