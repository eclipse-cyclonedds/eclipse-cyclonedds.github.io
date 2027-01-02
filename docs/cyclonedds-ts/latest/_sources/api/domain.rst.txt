DomainParticipant
=================

.. index:: DomainParticipant

``new DomainParticipant(domainId = 0)`` joins a domain using the native
Cyclone DDS configuration. Set ``CYCLONEDDS_URI`` before creating it.

``createTopic(name, type)`` binds a generated type support to a topic name
and returns a ``Topic``. Call ``assertLiveliness()`` on the participant for
writers using ``manual-by-participant`` liveliness.

Publishers and subscribers
--------------------------

.. index:: Publisher, Subscriber, GroupQos

Use explicit groups to share partitions and close related endpoints
together. Given a participant and an application topic, create a writer
and reader as follows.

.. code-block:: typescript

   const publisher = participant.createPublisher({ partitions: ['plant/east'] });
   const subscriber = participant.createSubscriber({ partitions: ['plant/*'] });
   const writer = publisher.createWriter(topic, { reliability: 'reliable' });
   const reader = subscriber.createReader(topic, { reliability: 'reliable' });

Both groups must belong to the same participant as their topics.
Subscribers can also create readers on content-filtered topics. Closing
a group closes its endpoints and leaves the topics available. Closing a
topic closes its endpoints across all groups. The existing
``topic.createWriter()`` and ``topic.createReader()`` shortcuts use implicit
groups and accept endpoint-level partitions.

Use ``participant.createBuiltinReader()`` to monitor the domain.
See :doc:`discovery` for sample types and discovery settings.
