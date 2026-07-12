const Address = require('../models/Address');

/**
 * GET /api/addresses
 * Get all addresses for the logged-in user
 */
const getAddresses = async (req, res) => {
  try {
    const addresses = await Address.find({ user_id: req.user.id }).sort({ is_default: -1, created_at: -1 });
    res.json({ success: true, data: addresses });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

/**
 * POST /api/addresses
 * Create a new address
 */
const createAddress = async (req, res) => {
  try {
    const { full_name, phone, address, city, is_default } = req.body;
    
    // If it's the first address, make it default automatically
    const count = await Address.countDocuments({ user_id: req.user.id });
    const isFirst = count === 0;

    const newAddress = new Address({
      user_id: req.user.id,
      full_name,
      phone,
      address,
      city,
      is_default: isFirst ? true : !!is_default,
    });

    await newAddress.save();
    res.status(201).json({ success: true, message: 'Address created', data: newAddress });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

/**
 * PUT /api/addresses/:id
 * Update an existing address
 */
const updateAddress = async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, phone, address, city, is_default } = req.body;

    const existingAddress = await Address.findOne({ _id: id, user_id: req.user.id });
    if (!existingAddress) {
      return res.status(404).json({ success: false, message: 'Address not found' });
    }

    existingAddress.full_name = full_name !== undefined ? full_name : existingAddress.full_name;
    existingAddress.phone = phone !== undefined ? phone : existingAddress.phone;
    existingAddress.address = address !== undefined ? address : existingAddress.address;
    existingAddress.city = city !== undefined ? city : existingAddress.city;
    
    if (is_default !== undefined) {
      existingAddress.is_default = is_default;
    }

    await existingAddress.save();
    res.json({ success: true, message: 'Address updated', data: existingAddress });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

/**
 * DELETE /api/addresses/:id
 * Delete an address
 */
const deleteAddress = async (req, res) => {
  try {
    const { id } = req.params;
    const deletedAddress = await Address.findOneAndDelete({ _id: id, user_id: req.user.id });
    
    if (!deletedAddress) {
      return res.status(404).json({ success: false, message: 'Address not found' });
    }

    // If we deleted the default address, make another one default
    if (deletedAddress.is_default) {
      const remainingAddress = await Address.findOne({ user_id: req.user.id });
      if (remainingAddress) {
        remainingAddress.is_default = true;
        await remainingAddress.save();
      }
    }

    res.json({ success: true, message: 'Address deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

module.exports = {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
};
