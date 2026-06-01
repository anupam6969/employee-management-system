import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";

export const getMessages = async (req, res) => {
  const otherUserId = req.query.userB || req.query.userA;

  if (!otherUserId) {
    return res.status(400).json({ message: "Teammate is required" });
  }

  const filter = {
    $or: [
      { sender: req.user.id, receiver: otherUserId },
      { sender: otherUserId, receiver: req.user.id }
    ]
  };

  const msgs = await Message.find(filter).sort({ createdAt: 1 });
  res.json(msgs);
};

export const getConversationSummaries = async (req, res) => {
  const userId = req.user.id;
  const messages = await Message.find({
    $or: [{ sender: userId }, { receiver: userId }]
  }).sort({ createdAt: -1 });
  const summaries = new Map();

  messages.forEach((message) => {
    const sender = String(message.sender);
    const receiver = String(message.receiver);
    const teammateId = sender === String(userId) ? receiver : sender;
    const summary = summaries.get(teammateId) || {
      teammateId,
      lastMessage: message,
      unreadCount: 0
    };

    if (receiver === String(userId) && !message.seen) summary.unreadCount += 1;
    summaries.set(teammateId, summary);
  });

  res.json(Array.from(summaries.values()));
};

export const markConversationSeen = async (req, res) => {
  const teammateId = req.params.teammateId;
  await Message.updateMany(
    { sender: teammateId, receiver: req.user.id, seen: false },
    { seen: true }
  );

  req.app.get("io")?.emit("messages:seen", {
    sender: teammateId,
    receiver: req.user.id
  });
  res.json({ message: "Conversation marked as seen" });
};

export const sendMessage = async (req, res) => {
  const receiver = req.body.receiver;
  const text = String(req.body.text || "").trim();

  if (!receiver || !text) {
    return res.status(400).json({ message: "Receiver and message text are required" });
  }

  if (String(receiver) === String(req.user.id)) {
    return res.status(400).json({ message: "Choose another teammate" });
  }

  const teammate = await User.exists({ _id: receiver });
  if (!teammate) {
    return res.status(404).json({ message: "Teammate not found" });
  }

  const message = await Message.create({
    sender: req.user.id,
    receiver,
    text
  });

  await Notification.create({
    recipient: receiver,
    sender: req.user.id,
    type: "message",
    title: "New chat message",
    message: text,
    link: "/chat"
  });

  req.app.get("io")?.emit("receiveMessage", message);
  res.status(201).json(message);
};
