const express = require('express');
const {
  getLaundrySlots,
  createLaundryBooking,
  cancelLaundryBooking,
} = require('../controllers/laundryController');
const { authenticate, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/slots', getLaundrySlots);
router.post('/bookings', requireRole('STUDENT'), createLaundryBooking);
router.delete('/bookings/:id', requireRole('STUDENT'), cancelLaundryBooking);

module.exports = router;
