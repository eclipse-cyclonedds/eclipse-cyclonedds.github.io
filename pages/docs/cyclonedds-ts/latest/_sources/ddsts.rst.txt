The TypeScript binding
======================

|var-project-short| |var-version| connects an ES module application to the
|var-core-project| C core through Node-API. It requires Node.js 20 or later.
The binding is experimental.

A domain participant joins a DDS domain. A topic names a stream of data and
associates it with a type. A writer publishes samples of that type. A reader
receives samples from matching writers. Several applications can share the same
topic by using the same domain, topic name, compatible types and compatible
quality of service (QoS).

The TypeScript codec serializes objects into XCDR buffers. The native addon
passes these buffers to the C core, which handles discovery, transport and
history. A reader takes buffers from its history and decodes them on the
JavaScript thread. The asynchronous iterator waits for native DDS notifications.
The addon uses a bounded Node-API thread-safe function queue. DDS threads
signal readiness and the Node.js event loop dispatches application callbacks.

Use :doc:`idlts` to share an IDL definition with a C application. A C peer
can generate its own mapping with the standard Cyclone DDS compiler.
