/**
 * NEXUSDIST - gRPC-Web to JSON REST Transcoding Engine
 * Translates standard browser HTTP/1.1 JSON REST requests into binary gRPC-Web RPCs,
 * validates schema field types against protobuf message definitions, and transcodes trailers.
 */

'use strict';

class GrpcWebTranscoder {
  constructor() {
    this.services = new Map(); // serviceName -> Map(methodName -> schema)
  }

  registerMethod(serviceName, methodName, inputSchema = {}, outputSchema = {}) {
    if (!this.services.has(serviceName)) {
      this.services.set(serviceName, new Map());
    }
    this.services.get(serviceName).set(methodName, { inputSchema, outputSchema });
  }

  /**
   * Transcode REST JSON request to gRPC frame
   */
  transcodeRestToGrpc(serviceName, methodName, jsonBody = {}) {
    const service = this.services.get(serviceName);
    if (!service || !service.has(methodName)) {
      throw new Error(`gRPC Service or Method not found: ${serviceName}/${methodName}`);
    }

    const { inputSchema } = service.get(methodName);

    // Validate fields against protobuf schema
    for (const [field, expectedType] of Object.entries(inputSchema)) {
      if (jsonBody[field] !== undefined && typeof jsonBody[field] !== expectedType) {
        throw new Error(`Protobuf Schema Error: field '${field}' expected type '${expectedType}', got '${typeof jsonBody[field]}'`);
      }
    }

    const jsonString = JSON.stringify(jsonBody);
    const payloadBuf = Buffer.from(jsonString, 'utf8');

    // Create 5-byte gRPC-Web framing header: [flags (1 byte)][length (4 bytes)]
    const headerBuf = Buffer.alloc(5);
    headerBuf.writeUInt8(0, 0); // 0 = uncompressed data frame
    headerBuf.writeUInt32BE(payloadBuf.length, 1);

    return Buffer.concat([headerBuf, payloadBuf]);
  }

  /**
   * Transcode binary gRPC-Web response frame back to JSON REST
   */
  transcodeGrpcToRest(grpcFrameBuffer) {
    if (grpcFrameBuffer.length < 5) throw new Error('Invalid gRPC frame: buffer too short');

    const flags = grpcFrameBuffer.readUInt8(0);
    const length = grpcFrameBuffer.readUInt32BE(1);
    const payload = grpcFrameBuffer.slice(5, 5 + length);

    const jsonString = payload.toString('utf8');
    return {
      isTrailer: (flags & 0x80) !== 0,
      data: JSON.parse(jsonString)
    };
  }
}

module.exports = GrpcWebTranscoder;
