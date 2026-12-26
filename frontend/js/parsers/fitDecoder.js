// Декодер FIT с поддержкой событий трансмиссии

function readSizedUint(view, offset, size, isLittleEndian) {
  if (size === 4) {
    const val = view.getUint32(offset, isLittleEndian);
    return val === 0xFFFFFFFF ? null : val;
  }
  const val = view.getUint16(offset, isLittleEndian);
  return val === 0xFFFF ? null : val;
}

function readRecord(view, offset, def, records, laps, gearEvents, semicirclesToDegrees, timeState, forcedTimestamp) {
  let currentOffset = 0;
  let record = {};

  for (let field of def.fields) {
    if (def.globalMsgNum === 20) {
      try {
        if (field.fieldNum === 0) {
          const val = view.getInt32(offset + currentOffset, def.isLittleEndian);
          if (val !== 0x7FFFFFFF) record.position_lat = val * semicirclesToDegrees;
        } else if (field.fieldNum === 1) {
          const val = view.getInt32(offset + currentOffset, def.isLittleEndian);
          if (val !== 0x7FFFFFFF) record.position_long = val * semicirclesToDegrees;
        } else if (field.fieldNum === 253) {
          record.timestamp = view.getUint32(offset + currentOffset, def.isLittleEndian);
          if (timeState) timeState.last = record.timestamp;
        } else if (field.fieldNum === 6 || field.fieldNum === 73) {
          const val = readSizedUint(view, offset + currentOffset, field.size, def.isLittleEndian);
          if (val !== null) record.speed = (val / 1000) * 3.6;
        } else if (field.fieldNum === 2 || field.fieldNum === 78) {
          const val = readSizedUint(view, offset + currentOffset, field.size, def.isLittleEndian);
          if (val !== null) record.altitude = (val / 5) - 500;
        } else if (field.fieldNum === 5) {
          const val = view.getUint32(offset + currentOffset, def.isLittleEndian);
          if (val !== 0xFFFFFFFF) record.distance = val / 100;
        } else if (field.fieldNum === 3) {
          record.heart_rate = view.getUint8(offset + currentOffset);
        } else if (field.fieldNum === 4) {
          record.cadence = view.getUint8(offset + currentOffset);
        } else if (field.fieldNum === 7) {
          const val = view.getUint16(offset + currentOffset, def.isLittleEndian);
          if (val !== 0xFFFF) record.power = val;
        }
      } catch (err) {}
    } else if (def.globalMsgNum === 19) {
      try {
        if (field.fieldNum === 2) {
          record.lap_start_time = view.getUint32(offset + currentOffset, def.isLittleEndian);
        } else if (field.fieldNum === 253) {
          record.timestamp = view.getUint32(offset + currentOffset, def.isLittleEndian);
          if (timeState) timeState.last = record.timestamp;
        }
      } catch (err) {}
    } else if (def.globalMsgNum === 21) {
      try {
        if (field.fieldNum === 0) {
          record.event = view.getUint8(offset + currentOffset);
        } else if (field.fieldNum === 3) {
          const val = view.getUint32(offset + currentOffset, def.isLittleEndian);
          record.event_data = val;
        } else if (field.fieldNum === 253) {
          record.timestamp = view.getUint32(offset + currentOffset, def.isLittleEndian);
          if (timeState) timeState.last = record.timestamp;
        }
      } catch (err) {}
    }
    currentOffset += field.size;
  }

  if (def.globalMsgNum === 20) {
    if (record.timestamp === undefined && forcedTimestamp !== null && forcedTimestamp !== undefined) {
      record.timestamp = forcedTimestamp;
    }
    if (record.position_lat !== undefined && record.position_long !== undefined) {
      records.push(record);
    }
  } else if (def.globalMsgNum === 19 && record.lap_start_time !== undefined) {
    laps.push({ startTime: record.lap_start_time });
  } else if (def.globalMsgNum === 21 && (record.event === 42 || record.event === 43) && record.event_data !== undefined) {
    const ts = record.timestamp !== undefined ? record.timestamp
      : (forcedTimestamp !== null && forcedTimestamp !== undefined ? forcedTimestamp : (timeState ? timeState.last : 0));
    gearEvents.push({
      timestamp: ts,
      rearGearNum: record.event_data & 0xFF,
      rearGearTeeth: (record.event_data >> 8) & 0xFF,
      frontGearNum: (record.event_data >> 16) & 0xFF,
      frontGearTeeth: (record.event_data >> 24) & 0xFF
    });
  }

  return currentOffset;
}

export const FitDecoder = {
  parse: function(buffer) {
    return new Promise((resolve, reject) => {
      try {
        const view = new DataView(buffer);
        let offset = 0;
        const headerLen = view.getUint8(0);
        const dataSize = view.getUint32(4, true);
        const endOffset = headerLen + dataSize;
        offset = headerLen;

        if (headerLen >= 12 && buffer.byteLength >= 12) {
          const sig = String.fromCharCode(
            view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11)
          );
          if (sig !== '.FIT') {
            reject(new Error('Некорректный FIT-файл: отсутствует сигнатура ".FIT"'));
            return;
          }
        }

        const localDefs = {};
        const records = [];
        const laps = [];
        const gearEvents = [];
        const SEMICIRCLES_TO_DEGREES = 180 / 2147483648;
        const timeState = { last: 0 };

        while (offset < endOffset && offset < buffer.byteLength) {
          const recordHeader = view.getUint8(offset++);

          if ((recordHeader & 0x80) !== 0) {
            const localMsgType = (recordHeader >> 5) & 0x03;
            const timeOffset = recordHeader & 0x1F;
            const def = localDefs[localMsgType];
            if (def) {
              let newTimestamp = (timeState.last & ~0x1F) + timeOffset;
              if (timeOffset < (timeState.last & 0x1F)) newTimestamp += 32;
              timeState.last = newTimestamp;
              offset += readRecord(view, offset, def, records, laps, gearEvents, SEMICIRCLES_TO_DEGREES, timeState, newTimestamp);
            }
            continue;
          }

          const isDefinition = (recordHeader & 0x40) !== 0;
          const localMsgType = recordHeader & 0x0F;

          if (isDefinition) {
            offset++;
            const architecture = view.getUint8(offset++);
            const isLittleEndian = architecture === 0;
            const globalMsgNum = view.getUint16(offset, isLittleEndian);
            offset += 2;

            const numFields = view.getUint8(offset++);
            const fields = [];

            for (let i = 0; i < numFields; i++) {
              const fieldNum = view.getUint8(offset++);
              const size = view.getUint8(offset++);
              const baseType = view.getUint8(offset++);
              fields.push({ fieldNum, size, baseType });
            }

            localDefs[localMsgType] = { globalMsgNum, isLittleEndian, fields };
          } else {
            const def = localDefs[localMsgType];
            if (def) {
              offset += readRecord(view, offset, def, records, laps, gearEvents, SEMICIRCLES_TO_DEGREES, timeState, null);
            } else {
              break;
            }
          }
        }
        resolve({ records, laps, gearEvents });
      } catch (e) {
        reject(e);
      }
    });
  }
};
