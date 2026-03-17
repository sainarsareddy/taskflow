const router = require('express').Router();
const Task = require('../models/Task');
const { authenticate } = require('../middleware/auth');

// Get tasks for a board
router.get('/board/:boardId', authenticate, async (req, res) => {
  try {
    const tasks = await Task.find({ board: req.params.boardId, isArchived: false })
      .populate('assignee', 'username')
      .populate('createdBy', 'username')
      .sort('order');
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create task
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, description, board, column, priority, dueDate, tags } = req.body;
    if (!title || !board || !column)
      return res.status(400).json({ error: 'title, board, column are required' });

    const count = await Task.countDocuments({ board, column });
    const task = await Task.create({
      title, description, board, column, priority, dueDate, tags,
      createdBy: req.user._id,
      order: count
    });

    await task.populate('createdBy', 'username');

    // Emit to board room
    const io = req.app.get('io');
    io.to(`board:${board}`).emit('task_created', task);

    res.status(201).json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update task
router.put('/:id', authenticate, async (req, res) => {
  try {
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedAt: new Date() },
      { new: true }
    ).populate('assignee', 'username').populate('createdBy', 'username');

    if (!task) return res.status(404).json({ error: 'Task not found' });

    const io = req.app.get('io');
    io.to(`board:${task.board}`).emit('task_updated', task);

    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Move task (column + order)
router.patch('/:id/move', authenticate, async (req, res) => {
  try {
    const { column, order, boardId } = req.body;
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      { column, order, updatedAt: new Date() },
      { new: true }
    );
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const io = req.app.get('io');
    io.to(`board:${boardId}`).emit('task_moved', { taskId: task._id, column, order, boardId });

    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete task
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const io = req.app.get('io');
    io.to(`board:${task.board}`).emit('task_deleted', { taskId: task._id, boardId: task.board });

    res.json({ message: 'Task deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Toggle checklist item
router.patch('/:id/checklist/:itemId', authenticate, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const item = task.checklist.id(req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Checklist item not found' });

    item.done = !item.done;
    await task.save();
    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
