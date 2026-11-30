/**
 * @file sm.h
 * @author Prof. Afonso Miguel / PUCPR
 * @date February 27, 2013
 * @brief Micro framework para maquinas de estados.
 * @version 1.1
 * @copyright MIT License
 */

#ifndef SM_H
#define SM_H

struct StateMachine;

typedef void (*pStateFunc)(struct StateMachine *);

typedef struct StateMachine{
  pStateFunc ptr;
  unsigned char entry;
} StateMachine;

#define STATE(name) void name(StateMachine *_sm_)
#define NEXT_STATE(name) _sm_->ptr = (pStateFunc)name
#define INIT(sm, name)          \
  {                             \
    sm.ptr = (pStateFunc)name;  \
    sm.entry = 1;               \
  }
#define EXEC(sm)                 \
  {                              \
    pStateFunc temp = sm.ptr;    \
    sm.ptr(&sm);                 \
    sm.entry = (temp != sm.ptr); \
  }
#define ENTRY (_sm_->entry)

#endif // SM_H
