Getting started
===============

Install the binding
-------------------

For an unpublished release, install the two local archives described in
:doc:`distribution`. Once the packages are on npm, create a project and
install the main package with optional dependencies enabled.

.. code-block:: console

   $ npm init -y
   $ npm install @eclipse-cyclonedds/cyclonedds

Define a topic type
-------------------

Save the following as ``Hello.idl``. The module becomes a prefix on the
generated TypeScript identifiers.

.. code-block:: text

   module Demo {
     @final struct Hello {
       long id;
       string<128> message;
     };
   };

.. code-block:: console

   $ npx idlts Hello.idl -o generated

Send and receive
----------------

Save this program as ``hello.mjs`` and run ``node hello.mjs``. Both endpoints
belong to one participant. The program waits up to five seconds for a match
before writing a volatile sample.

.. code-block:: javascript

   import { DomainParticipant } from '@eclipse-cyclonedds/cyclonedds';
   import { Demo_HelloType } from './generated/Hello.mjs';
   import { setTimeout as sleep } from 'node:timers/promises';

   const participant = new DomainParticipant(0);
   try {
     const topic = participant.createTopic('Greetings', Demo_HelloType);
     const reader = topic.createReader({ reliability: 'reliable' });
     const writer = topic.createWriter({ reliability: 'reliable' });
     const deadline = Date.now() + 5000;
     while (!writer.matchedCount) {
       if (Date.now() >= deadline) throw Error('Discovery timed out');
       await sleep(10);
     }
     writer.write({ id: 1, message: 'Hello DDS' });
     for await (const sample of reader.samples({ signal: AbortSignal.timeout(5000) })) {
       console.log(sample.message);
       break;
     }
   } finally {
     participant.close();
   }

You should see ``Hello DDS``. To use TypeScript, compile the generated
``Hello.ts`` alongside your application with NodeNext module resolution
and import ``./generated/Hello.js`` from your TypeScript source.

For a two-process example, build the repository as in :doc:`testing`,
run ``npm run generate:example``, then start
``node examples/helloworld/subscriber.mjs`` in one terminal and
``node examples/helloworld/publisher.mjs`` in another.
