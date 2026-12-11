const authService = require('../services/authService');

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body.username, req.body.password);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

function logout(req, res) {
  authService.logout(req.auth);
  res.json({ success: true, message: 'Logged out successfully.' });
}

function me(req, res) {
  res.json({
    success: true,
    data: {
      ...req.user,
      is_active: Boolean(req.user.is_active),
    },
  });
}

async function listUsers(req, res, next) {
  try {
    const users = await authService.listUsers();
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const user = await authService.createUser(req.body);
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const user = await authService.updateUser(req.params.id, req.body, req.user.user_id);
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    await authService.changePassword(
      req.user.user_id,
      req.body.current_password,
      req.body.new_password
    );
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  logout,
  me,
  listUsers,
  createUser,
  updateUser,
  changePassword,
};

