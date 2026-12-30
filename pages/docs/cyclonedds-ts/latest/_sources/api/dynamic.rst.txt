Resolve types at runtime
========================

.. index:: dynamic types, TypeObject, TypeInformation, runtime schema

A built-in publication or subscription sample includes ``typeInformation``
when its endpoint advertises a complete XTypes identity. Pass that sample
to ``participant.resolveType(endpoint)`` to look up the type and its
dependencies in the participant's domain. A sample from
``matchedEndpoints()`` works too. Lookup runs asynchronously and rejects
if the type cannot be resolved. The optional timeout is in milliseconds
and defaults to 5000.

.. code-block:: typescript

   import { DomainParticipant } from '@eclipse-cyclonedds/cyclonedds';

   const participant = new DomainParticipant();
   try {
     const publications = participant.createBuiltinReader('DCPSPublication');
     const ready = participant.createWaitSet().attach(publications.createReadCondition());
     const deadline = performance.now() + 5000;
     while (performance.now() < deadline) {
       if (!(await ready.wait(Math.max(0, Math.ceil(deadline - performance.now())))).length)
         break;
       const endpoint = publications.take(128)
         .find(peer => peer.topicName === 'Readings' && peer.typeInformation);
       if (!endpoint) continue;

       const { schema, support } = await participant.resolveType(endpoint);
       console.dir(schema, { depth: null });
       const topic = participant.createTopic(endpoint.topicName, support);
       const reader = topic.createReader({ typeConsistency: {
         kind: 'disallow-coercion', forceTypeValidation: true
       } });
       const samples = participant.createWaitSet().attach(reader.createReadCondition());
       if ((await samples.wait(5000)).length) console.log(reader.takeOne());
       break;
     }
   } finally {
     participant.close();
   }

``schema`` uses the same ``Schema`` tree as ``createTypeSupport``. It
describes named fields, member IDs, keys, bounds, extensibility and
recursive references. Aliases resolve to their underlying types.
``support`` carries the resolved XTypes metadata and exposes
``serialize``, ``serializeInto`` and ``deserialize``. It accepts
runtime values and checks their shape with the normal CDR codec. Values
decoded by this support have TypeScript type ``unknown``. Validate or
narrow them before use in application code. For a writer, select the
representation expected by the receiving endpoint using
``dataRepresentation``.

Type discovery requires a Cyclone DDS build with type discovery and a
remote endpoint that sends complete metadata. A Minimal TypeObject alone
does not carry member names. Resolution is limited to types Cyclone can
turn into a topic descriptor and that the TypeScript codec supports.
Maps, native bitsets and types with wide keys that Cyclone cannot describe
fail with an error. Application annotations outside the ``Schema`` model
are available only in the serialized XTypes metadata.
