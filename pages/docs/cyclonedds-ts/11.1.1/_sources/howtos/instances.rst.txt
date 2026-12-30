Manage keyed instances
=======================

.. index:: key, instance handle, disposal

Define a key for each sensor. Its history and lifecycle are independent of
the other sensors on the same topic.

.. code-block:: text

   @final struct Reading {
     @key unsigned long sensor;
     double temperature;
   };

Generate ``Reading.idl`` as in :doc:`/idlts`. With a participant open,
create a topic using the generated ``ReadingType`` and register an instance.

.. code-block:: typescript

   const topic = participant.createTopic('Readings', ReadingType);
   const reader = topic.createReader();
   const writer = topic.createWriter({ autodisposeUnregisteredInstances: false });
   const key = { sensor: 3 };
   const handle = writer.registerInstance(key);
   writer.write({ ...key, temperature: 19.5 });
   writer.dispose(handle);
   writer.write({ ...key, temperature: 20 });
   writer.unregisterInstance(key);

   for (const { data, info } of reader.takeWithInfo()) {
     console.log(info.instanceHandle, info.instanceState, data);
   }

Disposal marks the instance as disposed. The next write revives it.
Unregistering removes this writer's registration. With automatic disposal
disabled, the last writer leaving can cause a ``no-writers`` transition.
Take samples between operations to observe intermediate states. History
depth and timing determine which notifications remain available.
