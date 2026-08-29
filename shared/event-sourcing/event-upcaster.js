/**
 * NEXUSDIST - Event Schema Version Upcaster Pipeline
 * Automatically migrates legacy event payloads from older schema versions to current versions
 * on the fly during event stream replay, ensuring backward compatibility without modifying historical logs.
 */

'use strict';

class EventUpcasterPipeline {
  constructor() {
    this.upcasters = new Map(); // `${eventType}:v${sourceVer}` -> (payload) => upgradedPayload
  }

  registerUpcaster(eventType, sourceVersion, targetVersion, transformFn) {
    const key = `${eventType}:v${sourceVersion}->v${targetVersion}`;
    this.upcasters.set(key, transformFn);
  }

  upcast(eventType, currentVersion, targetVersion, payload) {
    let currentPayload = JSON.parse(JSON.stringify(payload));
    let ver = currentVersion;

    while (ver < targetVersion) {
      const nextVer = ver + 1;
      const key = `${eventType}:v${ver}->v${nextVer}`;
      const transform = this.upcasters.get(key);

      if (!transform) {
        throw new Error(`Missing event upcaster for ${eventType} from v${ver} to v${nextVer}`);
      }

      currentPayload = transform(currentPayload);
      ver = nextVer;
    }

    return currentPayload;
  }
}

module.exports = EventUpcasterPipeline;
