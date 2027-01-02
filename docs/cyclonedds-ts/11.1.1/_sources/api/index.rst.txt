API reference
=============

Import runtime classes and types from ``@eclipse-cyclonedds/cyclonedds``. The package
includes declarations in ``dist/index.d.ts``. Create topics and endpoints
through their parent objects.

.. toctree::
   :maxdepth: 1

   core
   domain
   discovery
   dynamic
   topic
   pub
   sub
   conditions
   loans

API stability review
--------------------

The binding is experimental. The supported import is the package root
``@eclipse-cyclonedds/cyclonedds``. Use ``new DomainParticipant()`` and its factories.
Native handles, direct construction of child entities, protected members
and imports from ``dist`` are implementation details. Use ``WaitSet.attach``
and ``detach`` to manage conditions. The internal ``Condition.connect``
helper is excluded from the declarations.

The review baseline in ``api/public.md`` records runtime exports, declared
types, inherited contracts, CLI entry points and the Node.js engine range.
``npm run api:check`` rebuilds the declarations and rejects differences.
For an intentional change, run ``npm run api:update`` and review the diff.
An added required QoS field, a narrowed input type or a changed return
type can break an existing consumer. Record migration guidance and test
the previous usage before accepting a breaking change.

Declaration comparisons cannot detect changes in defaults, ordering,
listener timing or borrowed buffer lifetime. Keep behavioral tests for
those contracts. In particular, ``read`` preserves data, ``take`` removes
it, and ``returnLoan()`` invalidates borrowed views. Review :doc:`loans`
before handing data to asynchronous code.
