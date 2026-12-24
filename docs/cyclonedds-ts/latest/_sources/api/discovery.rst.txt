Built-in topics and discovery
=============================

.. index:: discovery, BuiltinReader, DCPSParticipant, DCPSPublication, DCPSSubscription, DCPSTopic

Use a built-in reader to observe the domain without creating an application
topic or a matching endpoint. Discovery is asynchronous and includes local
entities. Each reader has its own history.

.. code-block:: typescript

   import { DomainParticipant } from '@eclipse-cyclonedds/cyclonedds';

   const participant = new DomainParticipant();
   try {
     const publications = participant.createBuiltinReader('DCPSPublication');
     const unread = publications.createReadCondition({ sampleState: 'not-read' });
     const waitset = participant.createWaitSet().attach(unread);
     if ((await waitset.wait(5000)).length) {
       for (const { data, info } of unread.takeWithInfo(256)) {
         if (data) console.log(data.topicName, data.typeName, data.participantKey);
         else console.log(info.instanceHandle, info.instanceState);
       }
     }
   } finally {
     participant.close();
   }

Choose a reader
---------------

``createBuiltinReader(name)`` infers the sample type from the topic name.

* ``DCPSParticipant`` provides ``key`` and ``qos``.
* ``DCPSTopic`` also provides ``topicName`` and ``typeName``.
* ``DCPSPublication`` describes writers and ``DCPSSubscription`` describes
  readers. Both provide the topic and type names, the endpoint's ``key``,
  ``participantKey``, ``participantInstanceHandle`` and ``qos``.

Compare ``participantKey`` with the participant sample's ``key`` or with
``participant.guid``. Participant and endpoint GUIDs are 32 lowercase hex
digits. ``writer.guid`` and ``reader.guid`` match the corresponding endpoint
keys. A topic key identifies a topic definition. Instance handles are local
``bigint`` values. Use ``info.instanceHandle`` to associate a removal
notification with a previously observed sample.

The ``qos`` snapshot includes available entity names, binary user, group and
topic data, partitions, presentation, reliability and durability. Binary
values are copied before DDS reclaims the sample. ``matchedEndpoints()``
includes the same endpoint fields for peers that match a particular reader
or writer.

Use ``read()`` to keep samples or ``take()`` to remove them. Both return
valid data only. Their ``WithInfo`` variants also expose lifecycle changes
with undefined data. The default batch size is 32. Use ``samples()`` for an
asynchronous stream of valid values, or attach a read condition to a WaitSet
for state filtering. Built-in readers also support ``setListener()`` and
``createStatusCondition()``. Closing the participant closes these readers.

Remote topic announcements
--------------------------

``DCPSTopic`` requires a core built with topic discovery support. Cyclone
DDS disables remote topic discovery endpoints by default. To exchange
explicit topic declarations, enable them on the participating processes
before creating participants. Include the following in the Cyclone DDS
configuration selected by ``CYCLONEDDS_URI``.

.. code-block:: xml

   <CycloneDDS>
     <Domain>
       <Discovery>
         <EnableTopicDiscoveryEndpoints>true</EnableTopicDiscoveryEndpoints>
       </Discovery>
     </Domain>
   </CycloneDDS>

The publication and subscription readers expose the topic names of
discovered endpoints even when explicit topic announcements are disabled.
