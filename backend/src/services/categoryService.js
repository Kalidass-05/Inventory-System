const db = require('../config/database');

async function getCategories() {
  const [rows] = await db.callProcedure('sp_get_categories', []);
  return rows;
}

async function addCategory({ category_name, description }) {
  const [rows] = await db.callProcedure('sp_add_category', [category_name, description || null]);
  return rows[0];
}

async function updateCategory(categoryId, { category_name, description }) {
  const [rows] = await db.callProcedure('sp_update_category', [
    Number(categoryId),
    category_name,
    description || null,
  ]);
  return rows[0];
}

async function deleteCategory(categoryId) {
  const [rows] = await db.callProcedure('sp_delete_category', [Number(categoryId)]);
  return rows[0];
}

module.exports = {
  getCategories,
  addCategory,
  updateCategory,
  deleteCategory,
};

