const router = require('express').Router();
const Board = require('../models/Board');
const Task = require('../models/Task');
const { authenticate } = require('../middleware/auth');

// Get all boards for user
router.get('/', authenticate, async (req, res) => {
  try {
    const boards = await Board.find({
      $or: [{ owner: req.user._id }, { members: req.user._id }],
      isArchived: false
    }).populate('owner', 'username').populate('members', 'username').sort('-updatedAt');
    res.json(boards);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create board
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, description, color, columns } = req.body;
    if (!title) return res.status(400).json({ error: 'Title is required' });

    const board = await Board.create({
      title, description, color,
      columns: columns || ['To Do', 'In Progress', 'Review', 'Done'],
      owner: req.user._id,
      members: [req.user._id]
    });

    await board.populate('owner', 'username');
    res.status(201).json(board);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single board
router.get('/:id', authenticate, async (req, res) => {
  try {
    const board = await Board.findById(req.params.id)
      .populate('owner', 'username email')
      .populate('members', 'username email');
    if (!board) return res.status(404).json({ error: 'Board not found' });
    res.json(board);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update board
router.put('/:id', authenticate, async (req, res) => {
  try {
    const board = await Board.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { ...req.body, updatedAt: new Date() },
      { new: true }
    );
    if (!board) return res.status(404).json({ error: 'Board not found or unauthorized' });
    res.json(board);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete board
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const board = await Board.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!board) return res.status(404).json({ error: 'Board not found or unauthorized' });
    await Task.deleteMany({ board: req.params.id });
    res.json({ message: 'Board deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Board stats
router.get('/:id/stats', authenticate, async (req, res) => {
  try {
    const board = await Board.findById(req.params.id);
    if (!board) return res.status(404).json({ error: 'Board not found' });

    const tasks = await Task.find({ board: req.params.id, isArchived: false });
    const stats = {};
    board.columns.forEach(col => {
      stats[col] = tasks.filter(t => t.column === col).length;
    });

    const priorityBreakdown = { low: 0, medium: 0, high: 0, critical: 0 };
    tasks.forEach(t => priorityBreakdown[t.priority]++);

    const overdue = tasks.filter(t => t.dueDate && new Date(t.dueDate) < new Date()).length;

    res.json({
      total: tasks.length,
      byColumn: stats,
      byPriority: priorityBreakdown,
      overdue,
      completionRate: tasks.length
        ? Math.round((stats['Done'] || 0) / tasks.length * 100)
        : 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
