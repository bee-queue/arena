const _ = require('lodash');
const router = require('express').Router();

const {BEE_STATES, BULLMQ_STATES} = require('../helpers/queueHelpers');
const ALL_JOB_STATES = _.uniq([...BEE_STATES, ...BULLMQ_STATES]);

const queueList = require('./queueList');
const queueDetails = require('./queueDetails');
const queueJobsByState = require('./queueJobsByState');
const jobSchedulers = require('./jobSchedulers');
const flowList = require('./flowList');
const flowDetails = require('./flowDetails');
const jobDetails = require('./jobDetails');

router.get('/', queueList);
router.get('/flows', flowList);
router.get('/flows/:flowHost/:connectionName', flowDetails);
router.get('/:queueHost/:queueName', queueDetails);
for (const state of ALL_JOB_STATES) {
  const assignState = (req, _res, next) => {
    req.params.state = state;
    next();
  };
  router.get(`/:queueHost/:queueName/${state}`, assignState, queueJobsByState);
  router.get(
    `/:queueHost/:queueName/${state}{.:ext}`,
    assignState,
    queueJobsByState
  );
}
router.get('/:queueHost/:queueName/job-schedulers', jobSchedulers);
router.get('/:queueHost/:queueName/:id', jobDetails);

module.exports = router;
