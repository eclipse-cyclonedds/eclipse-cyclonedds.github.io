Match a reader with a writer
=============================

.. index:: QoS, XTypes, discovery

To exchange data with a C writer, generate both mappings from the same
IDL and use matching domain IDs, topic names and partitions. For a strict
reader, require type information and equality of Minimal TypeIdentifiers.

.. code-block:: typescript

   const reader = topic.createReader({
     partitions: ['factory/east'],
     reliability: 'reliable',
     historyDepth: 8,
     typeConsistency: { kind: 'disallow-coercion', forceTypeValidation: true }
   });

   console.log(reader.matchedCount, reader.matchedEndpoints());
   console.log(reader.incompatibleQosStatus());

Allow time for discovery before inspecting the result. If no writer matches,
check the network interfaces and discovery peers configured through
``CYCLONEDDS_URI``. Check the partition names even if the incompatible QoS
count is zero. A reliable reader requires a reliable writer. A reader
requesting a deadline needs a writer offering an equal or shorter deadline.

For schema evolution, use ``allow-coercion`` and compatible appendable or
mutable types. The codec still checks local bounds. The binding rejects
``preventTypeWidening`` for keyed mutable readers because Cyclone DDS 11.1
can drop key-only lifecycle messages with this combination.
