## Overview

This is a simple demonstration of how to run Arena and connect it to [Bee Queue](https://github.com/mixmaxhq/bee-queue) or [Bull Queue](https://github.com/OptimalBits/bull) or [BullMQ](https://github.com/taskforcesh/bullmq).

## Requirements

- Node >= 7.6
- No other services running on ports 4735, 6379 or 6380 (6380 is only used by the read replica example)

## Start Redis

In case you don't have redis installed, there is a redis docker-compose for development purposes.

- Before starting Redis, make sure you have [docker-compose](https://docs.docker.com/compose/install/) installed.
- Then execute `npm run dc:up`

This starts a primary Redis on port 6379 and a read-only replica of it on port 6380.

## Install

`npm install`

## Running

`npm run start:fastify`

or

`npm run start:express`

or

`npm run start:bee`
or

`npm run start:bullmq`

or

`npm run start:bullmq_with_flows`

or, to test the optional `readReplica` connection (requires the docker-compose replica to be running):

`npm run start:bullmq_read_replica`

Then open http://localhost:4735 in your browser.
