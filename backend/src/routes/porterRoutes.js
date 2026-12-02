const express = require('express');
const {
  getPorterDashboard,
  borrowEquipment,
  returnEquipment,
  undoBorrow,
  reopenLoan,
  updateResourceStatus,
} = require('../controllers/porterController');
const { authenticate } = require('../middlewares/authMiddleware');
const { requirePorterRole } = require('../middlewares/roleMiddleware');

const router = express.Router();

router.use(authenticate, requirePorterRole);

router.get('/dashboard', getPorterDashboard);
router.post('/loans/borrow', borrowEquipment);
router.post('/loans/:id/return', returnEquipment);
router.post('/loans/:id/undo', undoBorrow);
router.post('/loans/:id/reopen', reopenLoan);
router.patch('/resources/:id/status', updateResourceStatus);

module.exports = router;
